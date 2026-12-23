// The skills, what comes before what, and the textbook chapters linked to them.
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { lessonsAdminApi } from '../../../../features/lessons/api';
import type { ContentOverview, NewChapter, Review, Skill } from '../../../../features/lessons/types';
import type { CaStyles } from '../../current-affairs/styles';
import { Button, Field, Segment } from '../../current-affairs/components/ui';
import { useSave } from '../useSave';

const STATE: Record<Review, string> = { in_review: 'To check', approved: 'Approved', rejected: 'Rejected', retired: 'Retired' };
const SOURCE: { value: NewChapter['sourceType']; label: string }[] = [{ value: 'source_extracted', label: 'Copied from the book or syllabus' }, { value: 'proposed', label: 'Our own suggestion' }];
const EMPTY = { board: '', grade: '', title: '', source: '', sourceType: 'source_extracted' as NewChapter['sourceType'], conceptIds: [] as string[] };

/** The small skills under their sub-concepts. An older map has none, so they are listed plainly. */
const groupsOf = (x: Skill) => (x.subConcepts?.length
  ? x.subConcepts.map((g) => ({ id: g.id, title: g.title, parts: x.microSkills.filter((m) => g.microSkillIds.includes(m.id)) }))
  : [{ id: x.id, title: '', parts: x.microSkills }]);

export default function SkillMap({ styles, data, onChanged }: { styles: CaStyles; data: ContentOverview; onChanged: () => Promise<void> }) {
  const { content, chapters, coverage: c } = data;
  const [form, setForm] = useState<typeof EMPTY | null>(null);
  const { busy, error, save } = useSave(onChanged);
  const title = (id: string) => content.concepts.find((x) => x.id === id)?.title || id;
  const set = (more: Partial<typeof EMPTY>) => setForm((f) => (f ? { ...f, ...more } : f));
  const ready = !!form && !!form.board.trim() && /^\d{1,2}$/.test(form.grade.trim()) && !!form.title.trim() && !!form.source.trim() && form.conceptIds.length > 0;
  const add = async () => {
    if (!form || !ready) return;
    const saved = await save(() => lessonsAdminApi.addChapter({ board: form.board.trim(), grade: Number(form.grade), subject: 'Mathematics', title: form.title.trim(), source: form.source.trim(), sourceType: form.sourceType, conceptIds: form.conceptIds }));
    if (saved) setForm(null);
  };

  return (
    <View style={{ gap: 14 }} testID="skill-map">
      <View style={styles.card}>
        <Text style={styles.cardTitle}>What is covered</Text>
        <Text style={styles.notes}>This is a small first set of skills. It does not cover a whole syllabus.</Text>
        <Text style={[styles.message, { marginTop: 8, lineHeight: 21 }]}>
          {c.lessonsApproved} of {c.lessons} lessons approved. {c.microSkillsWithLesson} of {c.microSkills} small skills have an approved lesson. {c.withChapter} of {c.concepts} skills are linked to an approved chapter.
        </Text>
        <Text style={[styles.listMeta, { marginTop: 8 }]}>Version {content.version}, {content.reviewStatus === 'approved' ? 'checked' : 'not checked yet'}. {content.provenance}</Text>
        <View style={[styles.row, { marginTop: 10 }]}>
          {content.reviewStatus === 'approved'
            ? <Button styles={styles} label="Mark as not checked" disabled={busy} onPress={() => save(() => lessonsAdminApi.reviewSkills('in_review'))} />
            : <Button styles={styles} label="I have checked this skill map" icon="check" disabled={busy} onPress={() => save(() => lessonsAdminApi.reviewSkills('approved'))} testID="map-approve" />}
        </View>
      </View>
      {!!error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Skills</Text>
        {!!c.objectives && <Text style={styles.cardSub}>{c.concepts} skills, {c.subConcepts} sub-concepts, {c.microSkills} small skills and {c.objectives} learning objectives.</Text>}
        {content.concepts.map((x) => (
          <View key={x.id} style={styles.listRow} testID={`map-${x.id}`}>
            <Text style={styles.listTitle}>{x.title}</Text>
            <Text style={styles.message}>{x.description}</Text>
            <Text style={styles.message}>Comes after: {x.prerequisites.length ? x.prerequisites.map(title).join(', ') : 'nothing, students start here'}</Text>
            {groupsOf(x).map((g) => (
              <View key={g.id} style={{ marginTop: 6, gap: 4 }}>
                {!!g.title && <Text style={[styles.label, { marginTop: 0 }]}>{g.title}</Text>}
                {g.parts.map((m) => (
                  <View key={m.id} style={{ paddingLeft: 12 }}>
                    <Text style={styles.message}>{m.title}</Text>
                    {(m.objectives || []).map((o) => <Text key={o.id} style={styles.listMeta} testID={`objective-${o.id}`}>The student can: {o.text}</Text>)}
                  </View>
                ))}
              </View>
            ))}
            <Text style={styles.listMeta}>{x.subject}, Grades {x.grades.join(', ')}. {x.id}</Text>
          </View>
        ))}
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Textbook chapters</Text>
        <Text style={styles.cardSub}>Link a chapter to the skills it needs. One skill can belong to many chapters.</Text>
        {!chapters.length && <Text style={[styles.message, { marginTop: 10 }]}>No chapters yet. Add them from the approved syllabus.</Text>}
        {chapters.map((ch) => (
          <View key={ch.id} style={styles.listRow}>
            <Text style={styles.listTitle}>{ch.board}, Grade {ch.grade}: {ch.title}</Text>
            <Text style={styles.message}>{ch.conceptIds.map(title).join(', ')}</Text>
            <Text style={styles.listMeta}>{STATE[ch.reviewStatus]}. {ch.sourceType === 'proposed' ? 'Our own suggestion' : 'Copied from the source'}: {ch.source}</Text>
            {ch.reviewStatus === 'in_review' && (
              <View style={styles.row}>
                <Button styles={styles} kind="primary" icon="check" label="Approve" disabled={busy} onPress={() => save(() => lessonsAdminApi.reviewChapter(ch.id, 'approved'))} testID={`chapter-approve-${ch.id}`} />
                <Button styles={styles} kind="danger" icon="x" label="Reject" disabled={busy} onPress={() => save(() => lessonsAdminApi.reviewChapter(ch.id, 'rejected'))} />
              </View>
            )}
          </View>
        ))}
        {!form && <View style={[styles.row, { marginTop: 12 }]}><Button styles={styles} icon="plus" label="Add a chapter" onPress={() => setForm(EMPTY)} testID="chapter-add" /></View>}
        {form && (
          <View style={{ marginTop: 12, gap: 6 }}>
            <Field styles={styles} label="Board" value={form.board} onChange={(board) => set({ board })} placeholder="CBSE" testID="chapter-board" />
            <Field styles={styles} label="Grade" value={form.grade} onChange={(grade) => set({ grade })} placeholder="4" testID="chapter-grade" />
            <Field styles={styles} label="Chapter name" value={form.title} onChange={(t) => set({ title: t })} testID="chapter-title" />
            <Field styles={styles} label="Where the name comes from" value={form.source} onChange={(source) => set({ source })} placeholder="Book or document name and page" testID="chapter-source" />
            <Segment styles={styles} testID="chapter-source-type" options={SOURCE} value={form.sourceType} onChange={(sourceType) => set({ sourceType })} />
            <Text style={styles.label}>Skills in this chapter</Text>
            <View style={styles.row}>
              {content.concepts.map((x) => {
                const on = form.conceptIds.includes(x.id);
                return <Button key={x.id} styles={styles} kind={on ? 'primary' : 'plain'} label={x.title} testID={`chapter-skill-${x.id}`} onPress={() => set({ conceptIds: on ? form.conceptIds.filter((i) => i !== x.id) : [...form.conceptIds, x.id] })} />;
              })}
            </View>
            <View style={[styles.row, { marginTop: 8 }]}>
              <Button styles={styles} kind="primary" label="Save chapter" disabled={!ready || busy} onPress={add} testID="chapter-save" />
              <Button styles={styles} label="Cancel" disabled={busy} onPress={() => setForm(null)} />
            </View>
          </View>
        )}
      </View>
    </View>
  );
}
