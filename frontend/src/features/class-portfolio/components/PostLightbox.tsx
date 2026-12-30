import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Modal, StyleSheet, TouchableOpacity, Image, TextInput, Platform, ScrollView, Linking, useWindowDimensions } from 'react-native';
import ActivityIndicator from '../../../components/common/AivorahLoader';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useAuth } from '../../../context/AuthContext';
import { spacing, radius, fonts } from '../../../theme';
import type { AppColors } from '../../../theme';
import { fetchComments, addComment, toggleLike, visibilityLabels, PortfolioPost, PortfolioComment, PortfolioReference } from '../api/classPortfolioApi';
import PortfolioCaption from './PortfolioCaption';

// Enter sends; Shift+Enter (and IME composition) keeps the default newline.
export function isSendKey(e: any): boolean {
  const n = e?.nativeEvent ?? {};
  return n.key === 'Enter' && !n.shiftKey && !n.isComposing;
}

function threadComments(comments: PortfolioComment[]) {
  const byId = new Map(comments.map(comment => [comment.id, comment]));
  const byParent = new Map<string | null, PortfolioComment[]>();
  for (const comment of comments) {
    const parentId = comment.replyTo && byId.has(comment.replyTo) ? comment.replyTo : null;
    const siblings = byParent.get(parentId) || [];
    siblings.push(comment);
    byParent.set(parentId, siblings);
  }
  const ordered: { comment: PortfolioComment; parent?: PortfolioComment; depth: number }[] = [];
  const visited = new Set<string>();
  const append = (comment: PortfolioComment, depth: number, parent?: PortfolioComment) => {
    if (visited.has(comment.id)) return;
    visited.add(comment.id);
    ordered.push({ comment, parent, depth });
    for (const child of byParent.get(comment.id) || []) append(child, depth + 1, comment);
  };
  for (const root of byParent.get(null) || []) append(root, 0);
  for (const ungrouped of comments) append(ungrouped, 0);
  return ordered;
}

// Full-screen media viewer + comment panel — the one genuinely new UI
// component this feature needed (no existing lightbox in the app to fork).
export default function PostLightbox({ post, initialIndex = 0, onClose, onLikeChanged, onReference, inline, classFeed, referencePosts = [] }: {
  post: PortfolioPost; initialIndex?: number; onClose: () => void; onLikeChanged: () => void;
  onReference?: (reference: PortfolioReference) => void; inline?: boolean; classFeed?: boolean;
  referencePosts?: PortfolioPost[];
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuth();
  const email = user?.email || '';
  const canComment = user?.role === 'parent' || user?.role === 'teacher' || user?.role === 'school_admin';
  const { width, height } = useWindowDimensions();

  const [index, setIndex] = useState(initialIndex);
  const [liked, setLiked] = useState(post.isLiked);
  const [likeCount, setLikeCount] = useState(post.likeCount);
  const [comments, setComments] = useState<PortfolioComment[]>([]);
  const threaded = useMemo(() => threadComments(comments), [comments]);
  const [loadingComments, setLoadingComments] = useState(true);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [mediaError, setMediaError] = useState<number | null>(null);
  const [reply, setReply] = useState<PortfolioComment | null>(null);
  const [replyReference, setReplyReference] = useState<string>();
  const [pickingReference, setPickingReference] = useState(false);
  const [referenceQuery, setReferenceQuery] = useState('');
  // State updates are async; the ref blocks a second Enter before re-render.
  const sendingRef = useRef(false);
  const inputRef = useRef<TextInput>(null);
  const canSend = !!draft.trim() && !sending;

  const load = useCallback(async () => {
    setLoadingComments(true);
    try {
      setComments(await fetchComments(post.id));
    } catch {
      setError('Could not load comments.');
    } finally {
      setLoadingComments(false);
    }
  }, [post.id]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetch on mount/post change, external sync
  useEffect(() => { load(); }, [load]);

  async function onLike() {
    setLiked((v) => !v);
    setLikeCount((c) => c + (liked ? -1 : 1));
    try {
      await toggleLike(post.id, email);
      onLikeChanged();
    } catch {
      setLiked((v) => !v);
      setLikeCount((c) => c + (liked ? 1 : -1));
    }
  }

  async function onSend() {
    const body = draft.trim();
    if (!body || sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    try {
      setError('');
      const created = classFeed ? await addComment(post.id, email, body, {
        replyTo: reply?.id, referencedPostId: replyReference,
      }) : await addComment(post.id, email, body);
      setComments((prev) => [...prev, created]);
      setDraft('');
      setReply(null);
      setReplyReference(undefined);
      setPickingReference(false);
      setReferenceQuery('');
      onLikeChanged();
    } catch (err: any) {
      setError(err.message || 'Could not send your comment.');
    } finally {
      sendingRef.current = false;
      setSending(false);
      inputRef.current?.focus();
    }
  }

  function onKeyPress(e: any) {
    if (Platform.OS !== 'web' || !isSendKey(e)) return;
    e.preventDefault?.();
    void onSend();
  }

  const attachment = post.attachments[index];
  const stack = inline || width < 700;
  const renderReference = (reference: PortfolioReference) => (
    <TouchableOpacity disabled={!onReference} accessibilityRole="button" onPress={() => onReference?.(reference)} style={{ padding: 10, borderLeftWidth: 3, borderLeftColor: colors.primary, backgroundColor: colors.cardDark }}>
      <Text style={styles.commentAuthor} numberOfLines={2}>Referenced post · {reference.caption}</Text>
      <Text style={styles.postDate}>{new Date(reference.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</Text>
    </TouchableOpacity>
  );

  const content = (
        <View style={[styles.sheet, { height: Math.min(720, height * 0.88) }, stack && { flexDirection: 'column' }, !attachment && { maxWidth: 660 }]}>
          {!!attachment && <View testID="post-attachment-viewer" style={[styles.mediaPane, stack && { flex: 0, minHeight: 0, height: '34%' }]}>
            {mediaError === index || attachment.type === 'file' ? (
              <TouchableOpacity style={styles.videoFallback} accessibilityRole="link"
                onPress={() => Linking.openURL(attachment.url).catch(() => setError('Could not open this attachment.'))}>
                <Feather name="download" size={24} color="#fff" />
                <Text style={{ color: '#fff', padding: 8 }} numberOfLines={2}>{attachment.name || 'Download file'}</Text>
                <Text style={{ color: '#fff' }}>Preview unavailable · Download file</Text>
              </TouchableOpacity>
            ) : attachment.type === 'audio' ? (
              Platform.OS === 'web' ? <audio src={attachment.url} controls onError={() => setMediaError(index)} style={{ maxWidth: '75%' }} />
                : <TouchableOpacity accessibilityRole="link" onPress={() => Linking.openURL(attachment.url).catch(() => setError('Could not open the audio.'))}><Feather name="headphones" size={28} color="#fff" /></TouchableOpacity>
            ) : attachment.type === 'video' ? (
              Platform.OS === 'web' ? (
                // @ts-ignore — HTML5 video, per this app's convention (expo-av removed, crashes on web)
                <video src={attachment.url} controls onError={() => setMediaError(index)} style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#000' }} />
              ) : (
                <TouchableOpacity style={styles.videoFallback} accessibilityRole="button" accessibilityLabel="Play video" onPress={() => Linking.openURL(attachment.url).catch(() => setError('Could not open the video.'))}>
                  <Feather name="play-circle" size={36} color="#fff" />
                </TouchableOpacity>
              )
            ) : (
              Platform.OS === 'web' ? (
                <img src={attachment.url} alt={attachment.name || 'Post attachment'} onError={() => setMediaError(index)} style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#000', display: 'block' }} />
              ) : (
                <Image source={{ uri: attachment.url }} style={styles.image} resizeMode="contain" onError={() => setMediaError(index)} />
              )
            )}

            {post.attachments.length > 1 && (
              <>
                {index > 0 && (
                  <TouchableOpacity style={[styles.navBtn, styles.navBtnLeft]} onPress={() => setIndex((i) => i - 1)} accessibilityRole="button">
                    <Feather name="chevron-left" size={20} color="#fff" />
                  </TouchableOpacity>
                )}
                {index < post.attachments.length - 1 && (
                  <TouchableOpacity style={[styles.navBtn, styles.navBtnRight]} onPress={() => setIndex((i) => i + 1)} accessibilityRole="button">
                    <Feather name="chevron-right" size={20} color="#fff" />
                  </TouchableOpacity>
                )}
              </>
            )}
          </View>}

          <View style={[styles.panel, (stack || !attachment) && { width: '100%', minWidth: 0, maxWidth: undefined, borderLeftWidth: 0 }]}>
            <View style={styles.panelHeader}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{(post.createdByName || post.createdBy || '?').charAt(0).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.creatorName}>{post.createdByName || post.createdBy}</Text>
                <Text style={styles.postDate}>{new Date(post.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</Text>
              </View>
              <TouchableOpacity style={{ padding: 8 }} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close">
                <Feather name="x" size={18} color={colors.textMain} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.commentsScroll}>
              {!!post.title && <Text style={[styles.creatorName, { fontSize: 22 }]}>{post.title}</Text>}
              {classFeed && <Text style={styles.tagLine}>{post.kind || 'General'} · {visibilityLabels[post.visibility || 'class']}</Text>}
              {!!post.caption && <PortfolioCaption caption={post.caption} style={styles.caption} />}
              {!!post.reference && renderReference(post.reference)}
              {!!post.learningOutcomes?.length && <Text style={styles.tagLine}>{post.learningOutcomes.join(' · ')}</Text>}
              {!!error && <Text style={{ color: colors.accentRed }}>{error}</Text>}
              {post.tags.length > 0 && (
                <Text style={styles.tagLine}>
                  Tagged: {post.tags.map((t) => t.studentName || 'Student').join(', ')}
                </Text>
              )}
              {loadingComments ? (
                <ActivityIndicator color={colors.accentYellow} style={{ marginTop: 20 }} />
              ) : comments.length === 0 ? (
                <Text style={styles.emptyComments}>No comments yet.</Text>
              ) : (
                threaded.map(({ comment: c, parent, depth }) => {
                  return <View key={c.id} style={[styles.commentRow, depth > 0 && { marginLeft: Math.min(depth, 3) * 12 }]}>
                    {!!parent && <Text style={styles.postDate} numberOfLines={1}>Reply to {parent.userName || 'comment'} · {parent.body}</Text>}
                    <Text style={styles.commentAuthor}>{c.userName || 'Parent'}</Text>
                    <Text style={styles.commentBody}>{c.body}</Text>
                    {!!c.reference && renderReference(c.reference)}
                    {classFeed && canComment && <TouchableOpacity accessibilityRole="button" onPress={() => { setReply(c); inputRef.current?.focus(); }}>
                      <Text style={[styles.actionText, { color: colors.primary, paddingVertical: 6 }]}>Reply</Text>
                    </TouchableOpacity>}
                  </View>;
                })
              )}
            </ScrollView>

            <View style={styles.actionsRow}>
              <TouchableOpacity style={styles.actionBtn} onPress={onLike} accessibilityRole="button">
                <Feather name="heart" size={17} color={liked ? colors.accentRed : colors.textMuted} />
                <Text style={styles.actionText}>{likeCount > 0 ? likeCount : 'Like'}</Text>
              </TouchableOpacity>
              <View style={styles.actionBtn}>
                <Feather name="message-circle" size={17} color={colors.textMuted} />
                <Text style={styles.actionText}>{comments.length > 0 ? comments.length : 'Comment'}</Text>
              </View>
            </View>

            {canComment && <>
              {classFeed && <View style={{ paddingHorizontal: spacing.md }}>
                {!!reply && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Cancel reply" onPress={() => setReply(null)}><Text style={styles.actionText}>Replying to {reply.userName || 'comment'} ×</Text></TouchableOpacity>}
                <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: pickingReference }} onPress={() => setPickingReference(value => !value)} style={{ paddingVertical: 6, flexDirection: 'row', gap: 7, alignItems: 'center' }}>
                  <Feather name="link" size={15} color={colors.primary} />
                  <Text style={styles.actionText} numberOfLines={1}>{replyReference ? `Reference · ${referencePosts.find(item => item.id === replyReference)?.title || referencePosts.find(item => item.id === replyReference)?.caption.slice(0, 60) || 'Class post'}` : 'Reference a post'}</Text>
                </TouchableOpacity>
                {pickingReference && <>
                  <TextInput accessibilityLabel="Search posts to reference" style={styles.input} value={referenceQuery} onChangeText={setReferenceQuery}
                    placeholder="Search earlier posts" placeholderTextColor={colors.textDim} />
                  <ScrollView style={{ maxHeight: 105 }} keyboardShouldPersistTaps="handled">
                    {[post, ...referencePosts.filter(item => item.id !== post.id && item.status === 'published')]
                      .filter(item => `${item.title || ''} ${item.caption}`.toLowerCase().includes(referenceQuery.toLowerCase()))
                      .slice(0, 10).map(item =>
                        <TouchableOpacity key={item.id} accessibilityRole="button" style={{ paddingVertical: 7 }}
                          onPress={() => { setReplyReference(item.id); setPickingReference(false); }}>
                          <Text style={styles.actionText} numberOfLines={1}>{item.id === post.id ? 'This post' : item.title || item.caption || 'Class post'}</Text>
                        </TouchableOpacity>)}
                  </ScrollView>
                  {replyReference && <TouchableOpacity accessibilityRole="button" style={{ paddingVertical: 7 }} onPress={() => { setReplyReference(undefined); setPickingReference(false); }}>
                    <Text style={styles.actionText}>Remove reference</Text>
                  </TouchableOpacity>}
                </>}
              </View>}
              <View style={styles.inputRow}>
                <TextInput
                  ref={inputRef}
                  testID="comment-input"
                  value={draft}
                  onChangeText={setDraft}
                  placeholder="Write your comment here"
                  placeholderTextColor={colors.textDim}
                  style={styles.input}
                  multiline
                  returnKeyType="send"
                  // Native: the return key submits and keeps the keyboard up. Web uses onKeyPress.
                  submitBehavior={Platform.OS === 'web' ? undefined : 'submit'}
                  onSubmitEditing={Platform.OS === 'web' ? undefined : () => void onSend()}
                  onKeyPress={onKeyPress}
                />
                <TouchableOpacity
                  testID="comment-send"
                  style={[styles.sendBtn, !canSend && styles.sendBtnDisabled]}
                  onPress={onSend}
                  disabled={!canSend}
                  accessibilityRole="button"
                  accessibilityLabel="Send comment"
                  accessibilityState={{ disabled: !canSend }}
                >
                  {sending
                    ? <ActivityIndicator size="small" color={colors.accentYellow} />
                    : <Feather name="send" size={18} color={canSend ? colors.accentYellow : colors.textDim} />}
                </TouchableOpacity>
              </View>
            </>}
          </View>
        </View>
  );
  return inline ? content : <Modal transparent animationType="fade" visible onRequestClose={onClose}>
    <View style={styles.overlay}>{content}</View>
  </Modal>;
}

function makeStyles(colors: AppColors) {
  return StyleSheet.create({
    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', alignItems: 'center', justifyContent: 'center', padding: 16 },
    sheet: {
      width: '100%', maxWidth: 960, maxHeight: '90%', flexDirection: Platform.OS === 'web' ? 'row' : 'column',
      backgroundColor: colors.bgDark, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.borderColor,
    },
    mediaPane: { flex: 1.4, minHeight: 300, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', position: 'relative' },
    image: { width: '100%', height: '100%' },
    videoFallback: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
    navBtn: {
      position: 'absolute', top: '50%', marginTop: -16, zIndex: 2,
      width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center',
    },
    navBtnLeft: { left: 10 },
    navBtnRight: { right: 10 },
    panel: { flex: 1, minWidth: 280, maxWidth: 380, borderLeftWidth: Platform.OS === 'web' ? 1 : 0, borderLeftColor: colors.borderColor },
    panelHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.borderColor },
    avatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: `${colors.accentYellow}33`, alignItems: 'center', justifyContent: 'center' },
    avatarText: { fontFamily: fonts.serif, fontSize: 12.5, fontWeight: '800', color: colors.accentYellow },
    creatorName: { fontFamily: fonts.serif, fontSize: 13, fontWeight: '700', color: colors.textHeading },
    postDate: { fontFamily: fonts.serif, fontSize: 11, color: colors.textDim },
    commentsScroll: { padding: spacing.lg, gap: 10 },
    caption: { fontFamily: fonts.serif, fontSize: 13, color: colors.textMain, lineHeight: 19, marginBottom: 8 },
    tagLine: { fontFamily: fonts.serif, fontSize: 11.5, color: colors.textDim, marginBottom: 10 },
    emptyComments: { fontFamily: fonts.serif, fontSize: 12.5, color: colors.textDim },
    commentRow: { marginBottom: 10 },
    commentAuthor: { fontFamily: fonts.serif, fontSize: 12, fontWeight: '700', color: colors.textHeading },
    commentBody: { fontFamily: fonts.serif, fontSize: 12.5, color: colors.textMuted, marginTop: 2 },
    actionsRow: { flexDirection: 'row', gap: 18, paddingHorizontal: spacing.lg, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.borderColor },
    actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    actionText: { fontFamily: fonts.serif, fontSize: 12.5, fontWeight: '600', color: colors.textMuted },
    inputRow: {
      flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: spacing.md,
      paddingLeft: spacing.md, paddingRight: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderColor,
    },
    sendBtn: { width: 44, height: 44, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
    sendBtnDisabled: { opacity: 0.5 },
    input: {
      flex: 1, fontFamily: fonts.serif, fontSize: 13, color: colors.textMain, maxHeight: 80,
      backgroundColor: colors.cardDark, borderWidth: 1, borderColor: colors.borderColor,
      borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 8,
    },
  });
}
