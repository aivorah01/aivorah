import React, { useCallback, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import StoryEditor from './StoryEditor';
import { Button, LoadState, Segment } from './ui';
import { listStories } from '../services/currentAffairsAdminService';
import { useLoad } from '../hooks/useLoad';
import { indiaToday, publicationLabel } from '../utils/dates';
import type { ContentStatus, StorySummary } from '../types';
import type { CaStyles } from '../styles';

// No approval step: the daily pipeline publishes 6 stories a day by itself.
// Admins look at what is live, fix it, or take it down.
const FILTERS: { value: ContentStatus; label: string }[] = [
  { value: 'published', label: 'Live' },
  { value: 'draft', label: 'Drafts' },
  { value: 'rejected', label: 'Taken down' },
];

/** Live stories (and drafts, and taken-down ones); opens the editor. */
export default function StoriesPanel({ styles, accent }: { styles: CaStyles; accent: string }) {
  const [status, setStatus] = useState<ContentStatus>('published');
  const [open, setOpen] = useState<string | null>(null);
  const fetchStories = useCallback(() => listStories(status), [status]);
  const { data, loading, error, reload } = useLoad(fetchStories, 'Could not load stories');
  const stories = data || [];
  const today = indiaToday();

  const row = (s: StorySummary) => {
    const pub = status === 'published' ? publicationLabel(s.publish_date, today) : null;
    return (
      <TouchableOpacity key={s.id} testID={`ca-story-row-${s.id}`} style={[styles.listRow, open === s.id && styles.listRowOn]} onPress={() => setOpen(s.id)}>
        <View style={styles.row}>
          <Text style={styles.chip}>{s.category}</Text>
          {pub ? <Text style={styles.chip} testID={`ca-story-when-${s.id}`}>{pub.label}</Text> : null}
          <Text style={styles.listMeta}>{s.publish_date} · {s.source}{s.reviewed_by === 'auto' ? ' · published automatically' : ''}</Text>
        </View>
        <Text style={styles.listTitle}>{s.title_kid}</Text>
        <Text style={styles.listMeta} numberOfLines={2}>{s.summary_kid}</Text>
        {/* The automatic fact check: "AUTO: CHECK - ..." says what to look at. */}
        {s.review_notes ? <Text style={styles.notes} numberOfLines={3}>{s.review_notes}</Text> : null}
      </TouchableOpacity>
    );
  };

  return (
    <View style={{ gap: 14 }}>
      <View style={styles.toolbar}>
        <Segment styles={styles} testID="ca-stories-filter" options={FILTERS} value={status}
          onChange={(v) => { setStatus(v); setOpen(null); }} />
        <Text style={styles.toolbarText}>{loading ? '' : `${stories.length} ${stories.length === 1 ? 'story' : 'stories'}`}</Text>
        <Button styles={styles} label="New story" icon="plus" kind="primary" onPress={() => setOpen('new')} testID="ca-story-new" />
      </View>

      <Text style={styles.message} testID="ca-stories-auto-note">
        Stories are published automatically every morning (6 a day). Open one to fix it, or take it down.
      </Text>

      {open ? <StoryEditor key={open} id={open} styles={styles} accent={accent} onChanged={reload} onClose={() => setOpen(null)} /> : null}

      <View style={styles.card}>
        <LoadState styles={styles} loading={loading && !data} error={error} onRetry={reload} color={accent} />
        {!loading && !error && !stories.length ? (
          <Text style={styles.emptyText} testID="ca-stories-empty">No stories here yet.</Text>
        ) : null}
        {stories.map(row)}
      </View>
    </View>
  );
}
