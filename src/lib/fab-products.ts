import type { EraId } from './quiz';

/**
 * Indicative FAB product matches for each money persona.
 *
 * Product names and summaries come from FAB's public personal-banking pages (bankfab.com/en-ae/personal,
 * read November 2026). Rates and fees are deliberately not shown: they change, and must come from FAB.
 *
 * Deliberately excluded from matching, pending FAB compliance guidance:
 *  - Loans (personal, car, secured, buyout): recommending credit from a personality journey is not responsible lending.
 *  - Elite products: eligibility depends on relationship criteria the journey does not (and should not) collect.
 *
 * BEFORE LAUNCH: FAB product, compliance and legal teams must confirm every product, summary, eligibility
 * note and link, and supply the specific product-page URLs (category pages are used until then).
 */
export type FabProduct = {
  name: string;
  category: 'Account' | 'Card' | 'Insurance' | 'Digital banking';
  summary: string;
  /** Why it fits this persona, in the persona's own terms. */
  why: string;
  /** Minimum monthly salary in AED, where FAB states one (cards). */
  minSalary?: number;
  url: string;
};

const URLS = {
  accounts: 'https://www.bankfab.com/en-ae/personal/accounts',
  cards: 'https://www.bankfab.com/en-ae/personal/credit-cards',
  insurance: 'https://www.bankfab.com/en-ae/personal/insurance',
  personal: 'https://www.bankfab.com/en-ae/personal'
};

export const FAB_HOME = URLS.personal;

export const PRODUCT_MATCHES: Record<EraId, FabProduct[]> = {
  // The Trader: value, growth, enjoying the rewards
  1: [
    { name: 'FAB Cashback Credit Card', category: 'Card', summary: 'Earn cashback on your everyday spending.', why: 'You like your money to work as hard as you do, even as you spend it.', minSalary: 5000, url: URLS.cards },
    { name: 'FAB One Account', category: 'Account', summary: 'An everyday account with no minimum balance charges and discounts from selected retailers.', why: 'Flexible everyday banking for someone always on the move.', url: URLS.accounts },
    { name: 'iSave Account', category: 'Account', summary: 'A savings account with no monthly fee or minimum balance, and no limit on withdrawals.', why: 'A place for your gains to keep growing between opportunities.', url: URLS.accounts }
  ],
  // The Steady Saver: security and planning
  2: [
    { name: 'iSave Account', category: 'Account', summary: 'A savings account with no monthly fee or minimum balance, and no limit on withdrawals.', why: 'Save first, steadily, and keep your reserve within reach.', url: URLS.accounts },
    { name: 'Personal Savings Account', category: 'Account', summary: 'An account that lets you earn while you save.', why: 'A dedicated home for the reserve you always like to keep.', url: URLS.accounts },
    { name: 'Life Insurance and Savings', category: 'Insurance', summary: 'Protection and savings for the long term.', why: 'Being prepared for every season, not just this one.', url: URLS.insurance }
  ],
  // The Explorer: experiences and connection
  3: [
    { name: 'FAB Etihad Guest Account', category: 'Account', summary: 'Earn Etihad Guest Miles when your salary arrives, with a free international remittance each month.', why: 'Every salary brings your next journey a little closer.', url: URLS.accounts },
    { name: 'Etihad Guest Credit Cards', category: 'Card', summary: 'Earn Etihad Guest Miles on your spending.', why: 'Turn everyday spending into new places to discover.', minSalary: 8000, url: URLS.cards },
    { name: 'Travel Insurance', category: 'Insurance', summary: 'Cover for your trips abroad.', why: 'Explore freely, knowing you are covered along the way.', url: URLS.insurance }
  ],
  // The Guardian: family and security
  4: [
    { name: 'FAB GEMS World Credit Card', category: 'Card', summary: 'Earn rewards on school fees.', why: 'Rewards on what matters most to you: your family’s future.', minSalary: 8000, url: URLS.cards },
    { name: 'EduPlus', category: 'Insurance', summary: 'A lifestyle insurance plan from FAB Insurance.', why: 'Plan ahead for the next generation.', url: URLS.insurance },
    { name: 'Home Insurance', category: 'Insurance', summary: 'Protection for your home and what is inside it.', why: 'Keep safe the place where your family comes together.', url: URLS.insurance }
  ],
  // The Future Maker: growth and planning, digital-first
  5: [
    { name: 'FAB Mobile', category: 'Digital banking', summary: 'Track, plan and stay in control with smart transactions, personalised insights and real-time alerts.', why: 'Plan your money with the tools of today.', url: URLS.personal },
    { name: 'iSave Account', category: 'Account', summary: 'A savings account with no monthly fee or minimum balance, and no limit on withdrawals.', why: 'Automate your savings and let them grow over the years.', url: URLS.accounts },
    { name: 'FAB Z Card', category: 'Card', summary: 'A credit card with no annual fee in the first year and streaming discounts.', why: 'A card built for a digital-first way of living.', minSalary: 5000, url: URLS.cards }
  ]
};

/** FAB's own published wording, shown wherever products are suggested. */
export const FAB_DISCLAIMER = 'All the information/options provided by FAB are for the purpose of customers’ informed decision making and will not be deemed as a specific advice or recommendation.';
