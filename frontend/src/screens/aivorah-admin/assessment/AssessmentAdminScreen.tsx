/** Skill Checks for the Aivorah team: approve questions, see how it is going, read the settings behind the results. */
import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Header from '../../../components/common/Header';
import ScreenLayout from '../../../components/common/ScreenLayout';
import { useTheme } from '../../../context/ThemeContext';
import { assessmentAdminApi } from '../../../features/assessment/api';
import type { Bank, Benchmark, Kpis, Library } from '../../../features/assessment/types';
import { makeStyles } from '../current-affairs/styles';
import { LoadState, Segment } from '../current-affairs/components/ui';
import QuestionBank from './components/QuestionBank';
import Numbers from './components/Numbers';
import AiTests from './components/AiTests';
import Rules from './components/Rules';
import { useLoad } from './useLoad';

type Tab = 'questions' | 'numbers' | 'ai' | 'rules';
const TABS: { value: Tab; label: string }[] = [{ value: 'questions', label: 'Questions' }, { value: 'numbers', label: 'Numbers' }, { value: 'ai', label: 'AI test results' }, { value: 'rules', label: 'Rules' }];
type Days = '7' | '30' | '90';
const DAYS: { value: Days; label: string }[] = [{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }];

export default function AssessmentAdminScreen({ navigation }: any) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [tab, setTab] = useState<Tab>('questions');
  const [days, setDays] = useState<Days>('30');
  const bank = useLoad<Bank>(assessmentAdminApi.bank, tab === 'questions');
  const kpis = useLoad<Kpis>(useCallback(() => assessmentAdminApi.kpis(Number(days)), [days]), tab === 'numbers');
  const library = useLoad<Library>(assessmentAdminApi.library, tab === 'rules');
  const benchmark = useLoad<Benchmark>(assessmentAdminApi.benchmark, tab === 'ai');
  const now = { questions: bank, numbers: kpis, ai: benchmark, rules: library }[tab];

  return (
    <ScreenLayout>
      <View style={styles.screen}>
        <Header title="Skill Checks" subtitle="Approve questions, follow the numbers and see the rules behind the results." onMenuPress={() => navigation?.openDrawer?.()} />
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.toolbar}>
            <Segment styles={styles} testID="assessment-tab" options={TABS} value={tab} onChange={setTab} />
            {tab === 'numbers' && <Segment styles={styles} testID="assessment-days" options={DAYS} value={days} onChange={setDays} />}
          </View>
          <LoadState styles={styles} loading={!now.data && !now.error} error={now.error} onRetry={now.reload} color={colors.accentYellow} />
          {tab === 'questions' && bank.data && <QuestionBank styles={styles} bank={bank.data} onChanged={bank.reload} />}
          {tab === 'numbers' && kpis.data && <Numbers styles={styles} kpis={kpis.data} />}
          {tab === 'ai' && benchmark.data && <AiTests styles={styles} data={benchmark.data} />}
          {tab === 'rules' && library.data && <Rules styles={styles} library={library.data} />}
        </ScrollView>
      </View>
    </ScreenLayout>
  );
}
