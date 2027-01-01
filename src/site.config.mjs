// Everything personal lives here.
const email = 'graham@grahampilkington.com'; // needs Cloudflare Email Routing before launch (see docs/launch.md)

export const SITE = {
  url: 'https://grahampilkington.com',
  name: 'Graham Pilkington',
  short: 'GP', // monogram used in the header, favicon and as the consulting mark
  role: 'AI consulting & software',
  location: 'Oxford, Ohio',
  tagline: 'I build apps, and AI tools that take repetitive work off your plate.',
  status: 'Taking on AI projects', // shown in the header strip; set '' to hide
  email,
  // The consulting name, same as the YouTube channel. To change it: edit `name` and
  // `line`, and set `mark: ''` to get a plain tile with the initials.
  // `name: ''` shows only "Graham Pilkington, AI consulting".
  agency: {
    name: 'The Boring Half',
    line: 'AI does the boring half of your job. You keep the rest.',
    mark: '/marks/agency.svg',
    youtube: '', // channel link; shown in the footer once it's set
  },
  // Google Calendar booking page. While this is '' the thank-you page doesn't offer a call.
  booking: '',
  links: [
    // Order = display order.
    { label: 'LinkedIn', href: 'https://www.linkedin.com/in/graham-pilkington/' },
    { label: 'GitHub', href: 'https://github.com/GrahamPilk' },
    { label: 'Email', href: `mailto:${email}` },
  ],
};
if (SITE.agency.youtube) SITE.links.splice(2, 0, { label: 'YouTube', href: SITE.agency.youtube });

// Everything below is plain text on purpose: no logos until the organization has given
// written permission. None of these are clients, and the pages say so.
// `show: false` hides an entry everywhere.

// Jobs and student work, listed on the Work page. Entries with `ring` also go on the
// home page ring, which has room for five tiles in total.
export const EXPERIENCE = [
  {
    name: 'Bendix',
    icon: 'gear', // plain drawing used on phones, not anyone's logo: 'gear', 'cap' or 'people'
    kind: 'Internship',
    role: 'Computer science intern',
    when: 'Summers 2025 and 2026',
    where: 'Avon, Ohio',
    ring: 'Two summers as an intern. I automated purchase order work that was done by hand.',
    points: [
      'Automated manual purchase order work with Power Automate and Power BI. It cut processing time and got rid of recurring data-entry errors.',
      'Wrote Python that reformats, standardizes and checks customer data before the engineering teams use it.',
      'Led a hardware test rig project across several teams, from first setup to finish.',
      'Ran temperature and reliability tests, and automated the signal monitoring to shorten them.',
    ],
    show: true,
  },
  {
    name: 'Miami Business Consulting',
    icon: 'people',
    kind: 'Student consulting',
    role: 'Technical lead',
    when: 'Fall 2026',
    where: 'Oxford, Ohio',
    ring: "Miami's student-run consulting group. I led a team that rebuilt an AI agent tool for businesses.",
    points: [
      'Led a team of student engineers and non-engineers that rebuilt an AI agent tool for businesses.',
      'Tested the existing tool to work out how it behaved, then designed the new version and helped build it.',
      'Set up several AI agents to split the work, use outside tools and make decisions step by step.',
    ],
    show: true,
  },
];

// School and everything else, listed on the About page.
export const BACKGROUND = [
  { name: 'Miami University', kind: 'School', detail: 'Computer Science, graduating May 2027.', show: true },
  { name: 'Side Hustle Club', kind: 'Vice president, 2025 to 2026', detail: 'Ran new member onboarding, interviewed more than 50 candidates and started a mentorship program.', show: true },
  { name: 'Eagle Scout', kind: 'Scouting', detail: 'Led a 12-person team through a community project that took more than 250 hours.', show: true },
];
