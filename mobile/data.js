// Official links (verified). Syllabus below is a plain-language summary of the UPSC Civil Services scheme;
// the exact wording is in the official notification at upsc.gov.in.
export const UPSC_SITE = 'https://upsc.gov.in';
export const PYQ_LINKS = [
  ['UPSC previous question papers (official)', 'https://upsc.gov.in/examinations/previous-question-papers'],
  ['UPSC question papers archive (earlier years)', 'https://upsc.gov.in/examinations/previous-question-papers/archives'],
];
export const NCERT_URL = 'https://ncert.nic.in/textbook.php';

export const SYLLABUS = {
  Prelims: [
    { title: 'Paper I — General Studies', meta: '200 marks · 2 hours · counts for the Prelims cut-off', items: [
      'Current events of national and international importance',
      'History of India and the Indian National Movement',
      'Indian and world geography — physical, social and economic',
      'Indian polity and governance — Constitution, political system, Panchayati Raj, public policy, rights issues',
      'Economic and social development — sustainable development, poverty, inclusion, demographics, social sector initiatives',
      'Environmental ecology, biodiversity and climate change (no subject specialisation needed)',
      'General science'] },
    { title: 'Paper II — CSAT', meta: '200 marks · 2 hours · qualifying only (33% needed)', items: [
      'Comprehension',
      'Interpersonal skills including communication skills',
      'Logical reasoning and analytical ability',
      'Decision-making and problem-solving',
      'General mental ability',
      'Basic numeracy and data interpretation (Class X level)',
      'English language comprehension (Class X level)'] },
  ],
  Mains: [
    { title: 'Paper A and Paper B — Language papers', meta: '300 marks each · qualifying, not counted in ranking', items: [
      'Paper A: one Indian language chosen from the Eighth Schedule',
      'Paper B: English',
      'Comprehension, precis, essay, translation and grammar'] },
    { title: 'Essay', meta: '250 marks · 3 hours', items: [
      'Two essays of 125 marks each, chosen from options in two sections',
      'Topics of general interest; tests clarity, structure and concise expression'] },
    { title: 'General Studies I — Heritage, History, Geography, Society', meta: '250 marks · 3 hours', items: [
      'Indian culture — art forms, literature and architecture from ancient to modern times',
      'Modern Indian history from the mid-18th century, the freedom struggle, post-independence consolidation',
      'World history — industrial revolution, world wars, colonisation, decolonisation, political philosophies',
      'Indian society — diversity, women, population, poverty, urbanisation, globalisation, communalism, regionalism, secularism',
      'Physical geography, distribution of key natural resources, geophysical phenomena, climate, industry location'] },
    { title: 'General Studies II — Governance, Constitution, Polity, Social Justice, International Relations', meta: '250 marks · 3 hours', items: [
      'Indian Constitution — features, amendments, basic structure, comparison with other countries',
      'Union and States — functions, federal issues, separation of powers, dispute redressal',
      'Parliament and state legislatures, executive and judiciary, ministries and departments',
      'Constitutional and statutory bodies, pressure groups, Representation of the People Act',
      'Government policies, welfare schemes for vulnerable sections, health, education, human resources, poverty and hunger',
      'Governance — transparency, accountability, e-governance, citizens charters, role of civil services',
      'India and its neighbourhood, bilateral and global groupings, Indian diaspora, international institutions'] },
    { title: 'General Studies III — Technology, Economy, Environment, Security, Disaster Management', meta: '250 marks · 3 hours', items: [
      'Indian economy — planning, resource mobilisation, growth, employment, inclusive growth, government budgeting',
      'Agriculture — cropping patterns, irrigation, subsidies, MSP, PDS, food processing, land reforms',
      'Infrastructure, investment models, effects of liberalisation',
      'Science and technology — IT, space, robotics, nano-technology, biotechnology, intellectual property rights',
      'Conservation, environmental pollution and degradation, environmental impact assessment',
      'Disaster management',
      'Internal security — organised crime and terrorism, cyber security, money laundering, border management, security forces'] },
    { title: 'General Studies IV — Ethics, Integrity and Aptitude', meta: '250 marks · 3 hours', items: [
      'Ethics and human interface, attitude, aptitude and foundational values for civil service',
      'Emotional intelligence and contributions of moral thinkers',
      'Public and civil service values, probity in governance',
      'Case studies on the above themes'] },
    { title: 'Optional subject — Paper I and Paper II', meta: '250 + 250 marks · 3 hours each', items: [
      'One subject chosen from the list of optional subjects in the official notification',
      'Two papers on the chosen subject; marks count towards final merit'] },
  ],
};

export const MARKS = {
  Prelims: [['Paper I — General Studies', '200', '2 hours'], ['Paper II — CSAT (qualifying, 33%)', '200', '2 hours']],
  Mains: [['Paper A — Indian language (qualifying)', '300', '3 hours'], ['Paper B — English (qualifying)', '300', '3 hours'], ['Essay', '250', '3 hours'],
    ['General Studies I', '250', '3 hours'], ['General Studies II', '250', '3 hours'], ['General Studies III', '250', '3 hours'], ['General Studies IV', '250', '3 hours'],
    ['Optional Paper I', '250', '3 hours'], ['Optional Paper II', '250', '3 hours']],
  notes: [
    'Prelims: both papers are objective (MCQ). Wrong answers lose one-third of the marks of that question. Prelims marks (400) do not count in the final ranking.',
    'Mains: 7 papers count = Essay 250 + GS I-IV 1000 + Optional 500 = 1750 marks. Language papers A and B are qualifying only.',
    'Interview (Personality Test): 275 marks.',
    'Final merit = Mains 1750 + Interview 275 = 2025 marks.'],
};

// NCERT textbooks opened on Philoid (a third-party reader, not the official NCERT site).
// Book links are exactly the ones supplied by the user.
export const BOOK_URL = code => 'https://ncert.philoid.app/book/' + code;
export const CLASS_URL = n => 'https://ncert.philoid.app/class/' + n;
const B = (subject, title, code) => ({ subject, title, code });
export const NCERT_BOOKS = {
  6: [B('History', 'History – Our Pasts', 'fess1_1'), B('Geography', 'The Earth: Our Habitat', 'fess2_1'), B('Political Science', 'Social and Political Life', 'fess3_1')],
  7: [B('History', 'Our Pasts – II', 'gess1_1'), B('Geography', 'Our Environment', 'gess2_1'), B('Political Science', 'Social and Political Life – II', 'gess3_1')],
  8: [B('History', 'Our Pasts – III, Part 1', 'hess1_1'), B('History', 'Our Pasts – III, Part 2', 'hess2_1'), B('Geography', 'Resources and Development', 'hess3_1'),
    B('Political Science', 'Social and Political Life – III', 'hess4_1'), B('Science', 'Science', 'hesc1_1')],
  9: [B('History', 'India and the Contemporary World – I', 'iess1_1'), B('Geography', 'Contemporary India – I', 'iess2_1'), B('Political Science', 'Democratic Politics – I', 'iess3_1'),
    B('Economics', 'Economics', 'iess4_1'), B('Mathematics', 'Mathematics', 'iemh1_1'), B('Science', 'Science', 'iesc1_1')],
  10: [B('History', 'India and the Contemporary World – II', 'jess3_1'), B('Geography', 'Contemporary India – II', 'jess1_1'), B('Political Science', 'Democratic Politics', 'jess4_1'),
    B('Economics', 'Understanding Economic Development', 'jess2_1'), B('Mathematics', 'Mathematics', 'jemh1_1'), B('Science', 'Science', 'jesc1_1')],
  11: [B('History', 'Themes in World History', 'kehs1_1'), B('Geography', 'Fundamentals of Physical Geography', 'kegy2_1'), B('Geography', 'India: Physical Environment', 'kegy1_1'),
    B('Geography', 'Practical Work in Geography', 'kegy3_1'), B('Political Science', 'Indian Constitution at Work', 'keps2_1'), B('Political Science', 'Political Theory', 'keps1_1'),
    B('Economics', 'Indian Economic Development', 'keec1_1'), B('Economics', 'Statistics for Economics', 'kest1_1'),
    B('Sociology', 'Introducing Sociology', 'kesy1_1'), B('Sociology', 'Understanding Society', 'kesy2_1')],
  12: [B('History', 'Themes in Indian History I', 'lehs1_1'), B('History', 'Themes in Indian History II', 'lehs2_1'), B('History', 'Themes in Indian History III', 'lehs3_1'),
    B('Geography', 'Fundamentals of Human Geography', 'legy1_1'), B('Geography', 'India: People and Economy', 'legy2_1'), B('Geography', 'Practical Work in Geography', 'legy3_1'),
    B('Political Science', 'Contemporary World Politics', 'leps1_1'), B('Political Science', 'Politics in India Since Independence', 'leps2_1'),
    B('Economics', 'Introductory Macroeconomics', 'leec1_1'), B('Economics', 'Introductory Microeconomics', 'leec2_1'),
    B('Sociology', 'Indian Society', 'lesy1_1'), B('Sociology', 'Social Change and Development in India', 'lesy2_1')],
};
