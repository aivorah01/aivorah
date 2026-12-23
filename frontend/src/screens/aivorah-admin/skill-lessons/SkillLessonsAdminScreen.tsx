/** Skill Lessons for the Aivorah team: read and approve lessons, see the skill map, the engines and the numbers. */
import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Header from '../../../components/common/Header';
import ScreenLayout from '../../../components/common/ScreenLayout';
import { useTheme } from '../../../context/ThemeContext';
import { lessonsAdminApi } from '../../../features/lessons/api';
import type { ContentOverview, EngineList, LessonKpis } from '../../../features/lessons/types';
import { useLoad } from '../assessment/useLoad';
import { makeStyles } from '../current-affairs/styles';
import { LoadState, Segment } from '../current-affairs/components/ui';
import Engines from './components/Engines';
import LessonNumbers from './components/LessonNumbers';
import Lessons from './components/Lessons';
import SkillMap from './components/SkillMap';

type Tab = 'lessons' | 'skills' | 'engines' | 'numbers';
const TABS: { value: Tab; label: string }[] = [{ value: 'lessons', label: 'Lessons' }, { value: 'skills', label: 'Skill map' }, { value: 'numbers', label: 'Numbers' }, { value: 'engines', label: 'Engines' }];
type Days = '7' | '30' | '90';
const DAYS: { value: Days; label: string }[] = [{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }];

export default function SkillLessonsAdminScreen({ navigation }: any) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [tab, setTab] = useState<Tab>('lessons');
  const [days, setDays] = useState<Days>('30');
  const content = useLoad<ContentOverview>(lessonsAdminApi.overview, tab === 'lessons' || tab === 'skills');
  const engines = useLoad<EngineList>(lessonsAdminApi.engines, tab === 'engines');
  const kpis = useLoad<LessonKpis>(useCallback(() => lessonsAdminApi.kpis(Number(days)), [days]), tab === 'numbers');
  const now = { lessons: content, skills: content, engines, numbers: kpis }[tab];

  return (
    <ScreenLayout>
      <View style={styles.screen}>
        <Header title="Skill Lessons" subtitle="Approve lessons, see how skills connect and check that everything is running." onMenuPress={() => navigation?.openDrawer?.()} />
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.toolbar}>
            <Segment styles={styles} testID="lessons-tab" options={TABS} value={tab} onChange={setTab} />
            {tab === 'numbers' && <Segment styles={styles} testID="lessons-days" options={DAYS} value={days} onChange={setDays} />}
          </View>
          <LoadState styles={styles} loading={!now.data && !now.error} error={now.error} onRetry={now.reload} color={colors.accentYellow} />
          {tab === 'lessons' && content.data && <Lessons styles={styles} colors={colors} data={content.data} onChanged={content.reload} />}
          {tab === 'skills' && content.data && <SkillMap styles={styles} data={content.data} onChanged={content.reload} />}
          {tab === 'engines' && engines.data && <Engines styles={styles} data={engines.data} onChanged={engines.reload} />}
          {tab === 'numbers' && kpis.data && <LessonNumbers styles={styles} kpis={kpis.data} />}
        </ScrollView>
      </View>
    </ScreenLayout>
  );
}
