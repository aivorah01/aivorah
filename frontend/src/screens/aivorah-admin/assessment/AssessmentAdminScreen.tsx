/** Skill Checks for the Aivorah team: approve questions, see how it is going, read the settings behind the results. */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Header from '../../../components/common/Header';
import ScreenLayout from '../../../components/common/ScreenLayout';
import { useTheme } from '../../../context/ThemeContext';
import { assessmentAdminApi } from '../../../features/assessment/api';
import type { Bank, Kpis, Library } from '../../../features/assessment/types';
import { makeStyles } from '../current-affairs/styles';
import { LoadState, Segment } from '../current-affairs/components/ui';
import QuestionBank from './components/QuestionBank';
import Numbers from './components/Numbers';
import Rules from './components/Rules';

type Tab = 'questions' | 'numbers' | 'rules';
const TABS: { value: Tab; label: string }[] = [{ value: 'questions', label: 'Questions' }, { value: 'numbers', label: 'Numbers' }, { value: 'rules', label: 'Rules' }];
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
  const now = { questions: bank, numbers: kpis, rules: library }[tab];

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
          {tab === 'rules' && library.data && <Rules styles={styles} library={library.data} />}
        </ScrollView>
      </View>
    </ScreenLayout>
  );
}

/** Loads when the tab is opened; what is on screen stays there while it loads again. */
function useLoad<T>(get: () => Promise<T>, active: boolean) {
  const [state, setState] = useState<{ from: () => Promise<T>; data: T | null; error: string } | null>(null);
  const reload = useCallback(async () => {
    try {
      const data = await get();
      setState({ from: get, data, error: '' });
    } catch (err: any) {
      setState({ from: get, data: null, error: err?.message || 'Could not load.' });
    }
  }, [get]);
  const mine = state?.from === get ? state : null;
  const needed = active && !mine;
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server when its tab opens
  useEffect(() => { if (needed) void reload(); }, [needed, reload]);
  return { data: mine?.data ?? null, error: mine?.error ?? '', reload };
}
