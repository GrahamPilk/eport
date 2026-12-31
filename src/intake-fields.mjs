// One list of questions, used by the form (src/pages/start.astro) and by the
// server check (publisher/intake.mjs), so the two can't drift apart.
export const SECTIONS = [
  { title: 'You', fields: [
    { name: 'name', label: 'Your name', type: 'text', required: true, max: 100, autocomplete: 'name' },
    { name: 'email', label: 'Email', type: 'email', required: true, max: 200, autocomplete: 'email' },
    { name: 'business', label: 'Business or brand', type: 'text', required: true, max: 120, autocomplete: 'organization' },
    { name: 'website', label: 'Website or main profile', type: 'text', max: 200, autocomplete: 'url' },
  ] },
  { title: 'The work', fields: [
    { name: 'goal', label: 'What do you want fixed, built or automated?', type: 'textarea', required: true, max: 3000, rows: 5,
      hint: 'Walk me through the task the way you do it today.' },
    { name: 'tools', label: 'Which tools do you use for it?', type: 'textarea', max: 1000, rows: 2,
      hint: 'For example Gmail, Google Sheets, Notion or Instagram.' },
    { name: 'hours', label: 'How much time does it take each week?', type: 'choice',
      options: ['Under 2 hours', '2 to 5 hours', '5 to 10 hours', 'Over 10 hours', 'Not sure'] },
    { name: 'result', label: "How will you know it's working?", type: 'textarea', max: 1500, rows: 3,
      hint: 'For example: "every new lead gets a reply draft within five minutes".' },
  ] },
  { title: 'The plan', fields: [
    { name: 'budget', label: 'Budget', type: 'choice', required: true,
      options: ['Under $500', '$500 to $1,000', '$1,000 to $2,500', 'Over $2,500', 'Not sure yet'] },
    { name: 'deadline', label: 'When do you need it?', type: 'choice', required: true,
      options: ['As soon as possible', 'Within 30 days', '1 to 3 months', 'No fixed date'] },
    { name: 'decider', label: 'Who decides on this?', type: 'choice', options: ['Just me', 'Me and someone else', 'Someone else'] },
    { name: 'talk', label: 'How do you want to talk it through?', type: 'choice', options: ['Email is fine', 'A short call'] },
    { name: 'source', label: 'How did you find me?', type: 'text', max: 200 },
  ] },
];
export const FIELDS = SECTIONS.flatMap((s) => s.fields);
