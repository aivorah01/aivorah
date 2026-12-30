export interface ReportSection { title: string; text?: string; items?: string[] }

/** The parts of the AI report the server sends (students-service GET …/ai-report), in reading order. */
export function reportSections(report: any): ReportSection[] {
  const r = report || {};
  const all: ReportSection[] = [
    { title: 'How your child is learning', text: r.learning_pattern_insight },
    { title: 'What is going well', text: r.whats_going_well },
    { title: 'Where to focus', text: r.where_to_focus },
    {
      title: 'Subject by subject',
      items: (r.subject_insights || []).filter((x: any) => x?.insight).map((x: any) => (x.subject ? `${x.subject}: ${x.insight}` : String(x.insight))),
    },
    { title: 'Study habit', text: r.consistency_insight },
    { title: 'Assignments', text: r.assignment_insight },
    { title: 'What you can do this week', items: (r.this_week_actions || []).filter(Boolean).map(String) },
  ];
  return all.filter((x) => x.text || x.items?.length);
}
