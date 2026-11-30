export type Choice = { id: string; title: string; description: string; consequence: string };
export type Era = {
  id: number; name: string; period: string;
  /** Optional reference image for the era (homepage tile and chapter panel), with alt text and crop focus. */
  image?: string; imageAlt?: string; imagePosition?: string;
  /** Chapter theme, shown after the period, e.g. 'THE AGE OF TRADE'. */
  eyebrow: string;
  /** Headline; titleEm is the italic second line. */
  title: string; titleEm: string; intro: string;
  scene: string;
  /** The question shown above the choices. */
  question: string;
  /** Design note on what this chapter's decision reveals. Not shown to visitors. */
  reveals: string;
  /** The artistic language the visitor's future image is painted in when this era is their match. */
  style: string;
  /** Historical note. NEEDS FACT-CHECK by FAB before launch. */
  fact: string; source: string;
  choices: Choice[];
};

// Five eras of money in this region. Historical notes are kept deliberately conservative and
// must be reviewed by FAB (and ideally a historian) before customers see them.
export const ERAS: Era[] = [
  {
    id: 1, name: 'The Age of Trade', period: 'c. 2500 BCE', eyebrow: 'BEFORE COINS',
    title: 'Trade what you have', titleEm: 'for what you need.',
    intro: 'Long before coins, people in this land traded copper from the mountains, dates and fish for grain, cloth and tools. Value was something you agreed on, face to face.',
    scene: 'Your family has smelted a small stock of copper. A trading boat bound for distant ports waits at the shore, and what you do with your share is up to you.',
    question: 'What do you do with what you have earned?',
    reveals: 'Whether the visitor grows, protects, shares or enjoys their resources.',
    style: 'Bronze Age rock-carving and copper-relief style: incised petroglyph lines, earthy copper, ochre and sandstone tones, simple stylised figures',
    fact: 'Ancient Mesopotamian texts describe a land called Magan as a source of copper. Magan is widely identified with parts of today’s UAE and Oman, where archaeologists have found evidence of Bronze Age copper working.',
    source: 'Magan (civilization): https://en.wikipedia.org/wiki/Magan_(civilization)',
    choices: [
      { id: 'A', title: 'Trade it all for growth', description: 'Exchange everything for goods in demand, to trade again for more.', consequence: 'You become someone who puts resources to work.' },
      { id: 'B', title: 'Keep a reserve', description: 'Hold back part of the copper for leaner times.', consequence: 'You become someone who always keeps something in reserve.' },
      { id: 'C', title: 'Provide for your family', description: 'Trade for the grain and cloth your family needs this season.', consequence: 'You become someone who puts the people you love first.' },
      { id: 'D', title: 'Invest in a better boat', description: 'Trade for a sturdier boat that can reach richer markets.', consequence: 'You become someone who invests today for a better tomorrow.' },
      { id: 'E', title: 'Bring home something beautiful', description: 'Trade for carnelian beads that catch the light.', consequence: 'You become someone who believes money should bring joy too.' },
      { id: 'F', title: 'Lend to a neighbour', description: 'Help a neighbour whose catch failed, to be repaid next season.', consequence: 'You become someone who believes prosperity is shared.' }
    ]
  },
  {
    id: 2, name: 'The Pearling Era', period: 'Late 19th – early 20th century', eyebrow: 'THE PEARLING SEASON',
    title: 'Dive deep,', titleEm: 'plan for the season.',
    intro: 'For generations, pearling shaped life along this coast. Crews spent months at sea each summer, and a whole system of advances, debts and shares followed the season.',
    scene: 'The diving season is about to begin. The captain offers you an advance on your share of the catch, and your family is waiting to hear what you decide.',
    question: 'How do you prepare for an uncertain season?',
    reveals: 'The visitor’s relationship with debt, risk, planning and family security.',
    style: '19th-century Gulf maritime painting: wooden dhows under full sail, warm sea light, pearl-white, deep blue and weathered teak tones',
    fact: 'Pearling was a major part of the Gulf economy until the early 20th century. Divers often received advances before the season, repaid from their share of the catch. The trade declined sharply from the 1930s as cultured pearls spread and the global depression hit demand.',
    source: 'UNESCO – Pearling, Testimony of an Island Economy: https://whc.unesco.org/en/list/1364',
    choices: [
      { id: 'A', title: 'Take the advance and budget it', description: 'Accept it, and plan every coin until the boats return.', consequence: 'You become someone who makes a plan and sticks to it.' },
      { id: 'B', title: 'Refuse the debt', description: 'Live on your savings rather than borrow against the catch.', consequence: 'You become someone who saves before spending.' },
      { id: 'C', title: 'Leave it with your family', description: 'Make sure they are provided for while you are at sea.', consequence: 'You become someone who keeps the people you love safe.' },
      { id: 'D', title: 'Dive the far oyster beds', description: 'Risk the deeper, richer waters for a bigger share.', consequence: 'You become someone who aims high and accepts the risk.' },
      { id: 'E', title: 'Plan a homecoming feast', description: 'Promise yourself a celebration when the season ends.', consequence: 'You become someone who makes time to celebrate.' },
      { id: 'F', title: 'Learn the merchant’s trade', description: 'Study how pearls are graded and sold, to earn more one day.', consequence: 'You become someone who invests in what you know.' }
    ]
  },
  {
    id: 3, name: 'A Crossroads of Currencies', period: 'Mid-20th century', eyebrow: 'MANY COINS, ONE CREEK',
    title: 'Many currencies,', titleEm: 'one crossroads.',
    intro: 'Before the dirham, many currencies passed through the region’s markets, including the silver Maria Theresa thaler, the Indian rupee and later a special Gulf rupee. Merchants, travellers and families moved between them every day.',
    scene: 'Your dhow has docked at a busy creek. Traders from many ports are exchanging goods and coins, and you hold a season’s earnings in your hand.',
    question: 'Where does your money go first?',
    reveals: 'Whether the visitor prioritises experiences, saving, family, record-keeping or enterprise.',
    style: 'Mid-century travel-poster style: bold flat shapes, dhow and creek silhouettes, saturated sunset oranges, teal and cream',
    fact: 'In 1959 the Reserve Bank of India issued a Gulf rupee for use in the Gulf. After the rupee was devalued in 1966, Abu Dhabi adopted the Bahraini dinar and the other emirates adopted the Qatar–Dubai riyal, until the UAE dirham replaced them.',
    source: 'Gulf rupee: https://en.wikipedia.org/wiki/Gulf_rupee',
    choices: [
      { id: 'A', title: 'Sail on to new markets', description: 'Travel to distant ports and see the world.', consequence: 'You become someone who collects experiences, not just things.' },
      { id: 'B', title: 'Save it in silver', description: 'Keep your savings in coins that hold their value.', consequence: 'You become someone who protects what you have built.' },
      { id: 'C', title: 'Send money home', description: 'Send most of it to family in another port.', consequence: 'You become someone who carries your family with you.' },
      { id: 'D', title: 'Keep a careful ledger', description: 'Record every rupee that comes in and goes out.', consequence: 'You become someone who knows exactly where your money goes.' },
      { id: 'E', title: 'Open a stall on the creek', description: 'Buy goods here to sell at a profit.', consequence: 'You become someone who sees opportunity everywhere.' },
      { id: 'F', title: 'Buy a gift for someone you love', description: 'Choose silk or perfume from a distant market.', consequence: 'You become someone who shows love through what you share.' }
    ]
  },
  {
    id: 4, name: 'The Dirham', period: '1973 onwards', eyebrow: 'A CURRENCY FOR A NATION',
    title: 'A new nation,', titleEm: 'a new dirham.',
    intro: 'Soon after the UAE was formed, the country introduced its own currency. The dirham gave families and businesses across the seven emirates a shared way to save, spend and build.',
    scene: 'It is 1973 and you are holding your first dirham notes. The country is growing fast around you: new roads, new schools and new banks opening their doors.',
    question: 'What do you build with your first dirhams?',
    reveals: 'What the visitor builds first: security, a family home, a business, connection, community or knowledge.',
    style: '1970s Emirati modernist illustration: clean geometric forms, desert gold, sky blue and white, optimistic and bright',
    fact: 'The UAE dirham was introduced in 1973 by the UAE Currency Board, replacing the currencies previously in use. The Central Bank of the UAE was established in 1980.',
    source: 'Central Bank of the UAE: https://www.centralbank.ae',
    choices: [
      { id: 'A', title: 'Open your first bank account', description: 'Keep your money safe and watch it grow.', consequence: 'You become someone who builds on solid foundations.' },
      { id: 'B', title: 'Save for a family home', description: 'Put a little aside every month for a home of your own.', consequence: 'You become someone who builds for the people you love.' },
      { id: 'C', title: 'Start a business', description: 'Open a shop to serve the growing city.', consequence: 'You become someone who builds something of your own.' },
      { id: 'D', title: 'Visit family abroad', description: 'Use your savings to reunite with people far away.', consequence: 'You become someone who values time with the people who matter.' },
      { id: 'E', title: 'Support a community project', description: 'Contribute to a new school or gathering place in your neighbourhood.', consequence: 'You become someone who believes in building together.' },
      { id: 'F', title: 'Learn to manage money', description: 'Learn how to budget and save before you spend.', consequence: 'You become someone who understands before acting.' }
    ]
  },
  {
    id: 5, name: 'Digital Money', period: 'Today', eyebrow: 'MONEY AT A TAP',
    title: 'Money at the speed', titleEm: 'of a tap.',
    intro: 'Today money moves through cards, apps and instant payments. The UAE has its own national card scheme, Jaywan, and the Central Bank is developing a digital form of the dirham.',
    scene: 'Your salary has just arrived, and your phone lights up with options: save, spend, earn rewards, protect, plan.',
    question: 'What do you do when your money is just a tap away?',
    reveals: 'The visitor’s everyday money habits: automating, rewards, long-term growth, protection, experiences or family support.',
    style: 'Contemporary digital art: luminous gradients, glowing threads of light, refined geometry and a calm, premium finish',
    fact: 'Jaywan is the UAE’s national card scheme. The Central Bank of the UAE is also developing a digital form of the dirham as part of its programme to modernise the country’s financial infrastructure.',
    source: 'Central Bank of the UAE: https://www.centralbank.ae',
    choices: [
      { id: 'A', title: 'Automate your savings', description: 'Move a set amount to savings the moment you are paid.', consequence: 'You become someone who makes good habits automatic.' },
      { id: 'B', title: 'Earn rewards on every spend', description: 'Make everyday spending work harder for you.', consequence: 'You become someone who makes money work as you spend it.' },
      { id: 'C', title: 'Grow it for the long term', description: 'Set money aside to grow over the years.', consequence: 'You become someone who thinks in years, not days.' },
      { id: 'D', title: 'Protect against the unexpected', description: 'Make sure you are covered for life’s surprises.', consequence: 'You become someone who prepares for what life brings.' },
      { id: 'E', title: 'Treat yourself to an experience', description: 'Book the trip or concert you have been dreaming of.', consequence: 'You become someone who believes life is for living.' },
      { id: 'F', title: 'Send support to family', description: 'Transfer money to family instantly, wherever they are.', consequence: 'You become someone who stays close, wherever you are.' }
    ]
  }
];
