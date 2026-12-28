/* Språkbytte norsk/engelsk.
   Den norske teksten står i HTML-en; her ligger bare den engelske.
   Valget huskes, og ?lang=en i lenken åpner siden rett på engelsk. */
(() => {
  const EN = {
    'nav.bakery': 'Bakery',
    'nav.military': 'Military',
    'nav.contact': 'Contact',

    'hero.kicker': 'Interactive CV',
    'hero.title': 'Hi, I’m Jens Aksel Bjørgo.<br><em>Walk through my CV with me.</em>',
    'hero.sub': 'Final-year informatics student at NTNU, looking for a summer job in 2027 in software development or security.',
    'hero.pill': '<span class="mouse"></span>Scroll to walk through my CV',
    'hero.skip': 'Skip to contact →',

    'job1.tag': 'Job 01',
    'job1.title': 'Service Assistant',
    'job1.meta': 'WB Samson Rykkinn (bakery) · 05.2022 – 08.2023',
    'job1.text': 'Opened and closed the shop on my own, handling cash reconciliation, customer service and daily operations.',
    'job2.tag': 'Job 02',
    'job2.title': 'Military Service',
    'job2.meta': 'Norwegian Cyber Defence Force · 08.2023 – 07.2024',
    'job2.text': 'Vehicle operator, base and security services. Guarding and securing military facilities under strict security routines, often without officers present. Responsible for the guard force’s vehicles.',
    'job3.tag': 'Job 03',
    'job3.title': 'Prison Officer (summer temp)',
    'job3.meta': 'Ila Prison and Detention Centre · Summer 2025 and single shifts 2026',
    'job3.text': '12-hour shifts in a high-security unit after two weeks of mandatory training. The job required staying calm and communicating clearly, even when things got tense.',
    'job4.tag': 'Job 04',
    'job4.title': 'Summer Lab Assistant',
    'job4.meta': 'IKM Rada AS, contracted to DNV · Høvik · 06.2026 – 08.2026',
    'job4.text': 'Prepared and sorted marine sediment samples in DNV’s accredited biology lab. Much of the work came down to precision, documentation and following quality routines to the letter.',

    'edu.tag': 'Part 2',
    'edu.title': 'Education',
    'edu.text': 'One step down, back to where it all started: school.',
    'vgs.tag': 'School 01',
    'vgs.title': 'Sandvika Upper Secondary School',
    'vgs.meta': 'General Studies · 2020 – 2023',
    'vgs.text': 'Advanced mathematics (R1 and R2) and Information Technology 1 and 2. This is where I wrote my first lines of code.',
    'ntnu.tag': 'School 02',
    'ntnu.title': 'Bachelor in Informatics',
    'ntnu.list': `
          <li><b>Security:</b> applied cryptography, network security, security and resilience in ICT systems, ethical hacking and penetration testing.</li>
          <li><b>Other:</b> software development (scrum in teams), databases, operating systems, data-driven software, AI and statistics.</li>
          <li><b>Grades:</b> Web Technology A, Computer Architecture A, OOP B, Software Development B, Database Systems B, Operating Systems B.</li>`,
    'ntnu.master': 'Planning a master’s degree from autumn 2027.',
    'next.tag': 'Next stop',
    'next.title': 'Summer job 2027?',
    'next.text': 'Development or security, ideally somewhere I can learn from people with more experience than me. Keep scrolling for contact info.',

    'c.kicker': 'Contact',
    'c.title': 'Let’s talk.',
    'c.email': 'Email',
    'c.projects': 'Projects',
    'c.skills': 'Skills',
    'c.lang': 'Norwegian (native) · English (fluent) · Spanish (school level)',
    'c.again': '↑ Take the walk again',

    'p.now': '2026 – now',
    'p.gh': 'View on GitHub →',
    'p.gh2': 'View on GitHub →',
    'p.beeware': 'Map-based web app where people warn each other about uncomfortable situations in the city. Reports are automatically linked to the nearest stop using Entur’s transit data (GTFS). Rate limiting, CSP, CSRF protection and automated tests.',
    'p.tutor': 'A teaching skill for Claude with simple explanations, illustrations, animations and quizzes, in Norwegian and English.',
    'p.hint': 'Daily guessing quiz: five riddles with four hints each, and a new set every day. The fewer hints you need, the more points you get. Afterwards you see how everyone else did. There is also a multiplayer mode where one player gives hints and the rest guess.',
    'p.hintgo': 'Try HINT →',
    'p.dh': 'A tool that makes it easier to pick, adjust or create a design for an idea. Browse a 3D wheel of design directions, open one and change colours, fonts, text and layout right on the page, or build a new page from ready-made sections. The result downloads as a standalone HTML file.',
    'p.dhgo': 'Try Designhub →',
    'p.dhgh': 'View the code on GitHub →',
    's.lang': 'Programming languages',
    's.ai': 'AI and prompting',
    's.ailist': `
          <li>Prompting</li><li>AI-assisted development</li><li>Claude Code</li><li>Building Claude skills</li>
        `,
    's.tools': 'Tools and platforms',
    'p.cvname': 'Interactive CV',
    'p.cv': 'This website. A pixel character walks through my jobs and education as you scroll. The world is drawn as SVG in code and turned into pixel art on a canvas, at 60 frames per second.',
    'p.cvgo': 'View the code on GitHub →',
  };

  const els = [...document.querySelectorAll('[data-i18n]')];
  els.forEach(e => { e._no = e.innerHTML; });
  const btns = [...document.querySelectorAll('.lang-switch button')];
  const META = {
    no: { title: 'Jens Aksel Bjørgo – CV', nav: 'Kapitler' },
    en: { title: 'Jens Aksel Bjørgo – CV', nav: 'Chapters' },
  };

  function setLang(l, save) {
    l = l === 'en' ? 'en' : 'no';
    window.LANG = l;
    document.documentElement.lang = l;
    els.forEach(e => { e.innerHTML = l === 'en' ? (EN[e.dataset.i18n] ?? e._no) : e._no; });
    document.title = META[l].title;
    document.querySelector('.chapters').setAttribute('aria-label', META[l].nav);
    btns.forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === l ? 'true' : 'false'));
    if (save) { try { localStorage.setItem('lang', l); } catch (e) { /* privat modus */ } }
    window.dispatchEvent(new CustomEvent('langchange', { detail: l }));
  }

  btns.forEach(b => b.addEventListener('click', () => setLang(b.dataset.lang, true)));

  // ?lang=en i lenken > tidligere valg > nettleserens språk
  let start = new URLSearchParams(location.search).get('lang');
  if (!start) { try { start = localStorage.getItem('lang'); } catch (e) { /* ignorer */ } }
  if (!start) start = /^(nb|nn|no)\b/i.test(navigator.language || '') ? 'no' : 'en';
  setLang(start, false);
})();
