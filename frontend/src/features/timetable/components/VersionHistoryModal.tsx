/**
 * Version history of one class or teacher timetable: every published,
 * scheduled and superseded version. View one read-only, or restore it as a
 * draft that goes through the same checks and Publish step.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text } from 'react-native';
import { useTheme } from '../../../context/ThemeContext';
import { fonts, radius } from '../../../theme';
import type { ManageOptions, Target, Version, VersionSummary } from '../types';
import { fetchVersion, fetchVersions, restoreVersion } from '../api';
import { STATUS_LABEL, STATUS_TONE, fmtDate, fmtDateTime } from '../utils';
import WeekGrid from './WeekGrid';
import { TTBadge, TTBanner, TTButton, TTError, TTLoading, TTModal, TTText } from '../ui/TimetableUi';

const SOURCE: Record<string, string> = { upload: 'Uploaded file', pdf: 'Uploaded PDF', edit: 'Edited', restore: 'Restored', legacy: 'Before version history' };

export default function VersionHistoryModal({ visible, target, label, options, hasDraft, onClose, onRestored }: {
  visible: boolean; target: Target; label: string; options: ManageOptions | null; hasDraft: boolean; onClose: () => void; onRestored: (d: Version) => void;
}) {
  const { colors } = useTheme();
  const [list, setList] = useState<VersionSummary[] | null>(null);
  const [error, setError] = useState('');
  const [viewing, setViewing] = useState<Version | null>(null);
  const [busy, setBusy] = useState('');
  const [confirm, setConfirm] = useState<VersionSummary | null>(null);

  const load = useCallback(async () => {
    setError('');
    try { setList((await fetchVersions(target)).versions); } catch (e: any) { setError(e.message); }
  }, [target]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- load when opened
  useEffect(() => { if (visible) load(); }, [visible, load]);

  const view = async (v: VersionSummary) => {
    setBusy(v.id);
    try { setViewing((await fetchVersion(v.id)).version); } catch (e: any) { setError(e.message); } finally { setBusy(''); }
  };
  const restore = async (v: VersionSummary) => {
    setBusy(v.id); setError('');
    try { const r = await restoreVersion(v.id); setConfirm(null); onRestored(r.draft); } catch (e: any) { setConfirm(null); setError(e.message); } finally { setBusy(''); }
  };
  const teacherName = (id: string | null) => (id ? options?.teachers.find((t) => t.id === id)?.name || null : null);

  return (
    <>
      <TTModal visible={visible && !viewing && !confirm} onClose={onClose} title={`Version history · ${label}`} width={720} testID="tt-history"
        subtitle="Earlier versions are kept. Restoring makes a draft you review, check and publish.">
        {error ? <TTError message={error} onRetry={load} /> : !list ? <TTLoading /> : list.length === 0 ? <TTText variant="small">No versions yet.</TTText> : list.map((v) => (
          <View key={v.id} style={{ padding: 12, borderRadius: radius.sm, borderWidth: 1, borderColor: v.live ? colors.primary : colors.borderColor, gap: 6 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontFamily: fonts.sans, fontWeight: '800', fontSize: 16, color: colors.textHeading }}>Version {v.versionNo}</Text>
              <TTBadge tone={v.live ? 'success' : STATUS_TONE[v.status] || 'neutral'} label={v.live ? 'Live now' : STATUS_LABEL[v.status as keyof typeof STATUS_LABEL] || v.status} />
              <Text style={{ fontFamily: fonts.sans, color: colors.textMuted }}>{SOURCE[v.source] || v.source}{v.sourceFileName ? ` · ${v.sourceFileName}` : ''}</Text>
            </View>
            <TTText variant="small">
              {v.status === 'draft' ? `Draft, saved ${fmtDateTime(v.updatedAt)}` : `Published ${fmtDateTime(v.publishedAt)}${v.publishedBy ? ` by ${v.publishedBy}` : ''}`}
              {v.effectiveFrom ? ` · effective ${fmtDate(v.effectiveFrom)}` : ''} · {v.lessons} lessons
            </TTText>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <TTButton size="sm" variant="secondary" icon="eye" label="View" onPress={() => view(v)} loading={busy === v.id && !confirm} />
              {!v.live && v.status !== 'draft' && <TTButton size="sm" variant="secondary" icon="rotate-ccw" label="Restore" onPress={() => setConfirm(v)} disabled={hasDraft} testID={`tt-restore-${v.versionNo}`} />}
            </View>
          </View>
        ))}
        {hasDraft && <TTBanner tone="info" title="A draft is open">Publish or discard the open draft before restoring another version.</TTBanner>}
      </TTModal>
      <TTModal visible={!!viewing} onClose={() => setViewing(null)} title={`Version ${viewing?.versionNo} · ${label}`} width={1100}
        subtitle={viewing ? `${STATUS_LABEL[viewing.status as keyof typeof STATUS_LABEL] || viewing.status} · ${fmtDateTime(viewing.publishedAt || viewing.updatedAt)}` : ''}
        footer={<TTButton variant="secondary" label="Back to history" onPress={() => setViewing(null)} />}>
        {viewing && <WeekGrid periods={viewing.periodDefs} days={viewing.workingDays} entries={viewing.entries} perspective={viewing.kind} teacherName={teacherName} highlightToday={false} />}
      </TTModal>
      <TTModal visible={!!confirm} onClose={() => setConfirm(null)} title={`Restore version ${confirm?.versionNo}?`}
        footer={(<><TTButton variant="secondary" label="Cancel" onPress={() => setConfirm(null)} /><TTButton icon="rotate-ccw" label="Restore as draft" onPress={() => confirm && restore(confirm)} loading={!!busy} testID="tt-restore-confirm" /></>)}>
        <TTText>A draft is made with version {confirm?.versionNo}’s timetable. The live timetable stays until you check and publish the draft.</TTText>
      </TTModal>
    </>
  );
}
