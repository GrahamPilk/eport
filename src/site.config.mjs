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

// School and organizations, shown on the home page ring and the About page.
// Plain-text names only: no logos until each one has given written permission.
// None of these are clients, and the page says so. `show: false` hides an entry everywhere.
export const BACKGROUND = [
  {
    name: 'Miami University',
    icon: 'cap', // plain drawing used on phones, not anyone's logo: 'cap' or 'people'
    kind: 'School',
    detail: 'Computer Science, graduating May 2027.',
    show: true,
  },
  {
    name: 'Miami Business Consulting',
    icon: 'people',
    kind: 'Student consulting',
    detail: "Miami's student-run consulting group. I was tech lead on an AI agent project.",
    show: true,
  },
];
