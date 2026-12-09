import { DEFAULT_THEME, newId, type Block, type Doc, type PageTone, type Theme } from './schema';

const today = () =>
  new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

function base(blocks: Block[], theme?: Partial<Theme>): Doc {
  return { version: 1, blocks, theme: { ...DEFAULT_THEME, ...theme } };
}

export type TemplateId =
  | 'blank'
  | 'saqrih'
  | 'service'
  | 'retainer'
  | 'website'
  | 'ecommerce'
  | 'app'
  | 'branding'
  | 'seo'
  | 'social'
  | 'launch'
  | 'video'
  | 'migration'
  | 'care'
  | 'discovery'
  | 'sow'
  | 'estimate';

export type TemplateCategory =
  | 'Start here'
  | 'Website & product'
  | 'Brand & design'
  | 'Marketing & growth'
  | 'Commercial';

export type TemplateDefinition = {
  id: TemplateId;
  name: string;
  category: TemplateCategory;
  description: string;
  /** What the reader gets, in three or four words each. Used by the picker. */
  highlights: string[];
};

export const TEMPLATES: TemplateDefinition[] = [
  {
    id: 'blank',
    name: 'Blank document',
    category: 'Start here',
    description: 'An empty A4 page with just a cover. Start from nothing.',
    highlights: ['One cover page'],
  },
  {
    id: 'saqrih',
    name: 'Catalogue website (Saqrih)',
    category: 'Website & product',
    description:
      'The full 15-page published proposal, page for page: noir masthead, scope, information architecture, timeline, payment and terms.',
    highlights: ['Noir identity', 'WooCommerce scope'],
  },
  {
    id: 'service',
    name: 'Professional services',
    category: 'Commercial',
    description:
      'A fixed-fee engagement: situation, scope, phased investment, timeline and a signature page. The everyday proposal.',
    highlights: ['Fixed fee', 'Phased pricing'],
  },
  {
    id: 'retainer',
    name: 'Monthly retainer',
    category: 'Commercial',
    description:
      'Ongoing design and engineering time, with monthly bands, how the queue works and rollover terms.',
    highlights: ['Monthly bands', 'Rollover terms'],
  },
  {
    id: 'website',
    name: 'Website design & development',
    category: 'Website & product',
    description:
      'Marketing site build: brief, scope, page-by-page architecture, investment, launch timeline and handover.',
    highlights: ['Sitemap', 'Launch plan'],
  },
  {
    id: 'ecommerce',
    name: 'E-commerce store build',
    category: 'Website & product',
    description:
      'A catalogue-first store on Shopify or WooCommerce: product structure, admin training, what stays out of scope.',
    highlights: ['Catalogue', 'Noir identity'],
  },
  {
    id: 'app',
    name: 'Mobile app / product sprint',
    category: 'Website & product',
    description:
      'Product design and build for iOS and Android: platform scope, release plan, store submission and support.',
    highlights: ['Release plan', 'Store launch'],
  },
  {
    id: 'branding',
    name: 'Brand identity system',
    category: 'Brand & design',
    description:
      'Logo, type, colour and application: the assets delivered, the rounds included and the roll-out plan.',
    highlights: ['Asset list', 'Roll-out'],
  },
  {
    id: 'seo',
    name: 'SEO & content growth',
    category: 'Marketing & growth',
    description:
      'Technical fixes, content engines and reporting: a 90-day programme with measurable targets.',
    highlights: ['90-day plan', 'Reporting'],
  },
  {
    id: 'social',
    name: 'Social media management',
    category: 'Marketing & growth',
    description:
      'A monthly content retainer: channels, cadence, production workflow, reporting and ad-hoc shoots.',
    highlights: ['Content calendar', 'Monthly rate'],
  },
  {
    id: 'launch',
    name: 'Product launch campaign',
    category: 'Marketing & growth',
    description:
      'A dated launch: creative, channels, budget split, milestones and the measurement plan.',
    highlights: ['Budget split', 'Milestones'],
  },
  {
    id: 'video',
    name: 'Video production',
    category: 'Brand & design',
    description:
      'A shoot and edit: treatment, shot list, deliverables by format, usage rights and the day rate.',
    highlights: ['Shot list', 'Deliverables'],
  },
  {
    id: 'migration',
    name: 'Platform migration',
    category: 'Website & product',
    description:
      'Move a running site without losing traffic: inventory, redirects, downtime window and rollback plan.',
    highlights: ['Redirect map', 'Rollback'],
  },
  {
    id: 'care',
    name: 'Care & maintenance plan',
    category: 'Commercial',
    description:
      'The after-launch agreement: what is monitored, response windows, hours included and what costs extra.',
    highlights: ['Response times', 'Hours pool'],
  },
  {
    id: 'discovery',
    name: 'Discovery sprint',
    category: 'Commercial',
    description:
      'A two-week paid discovery that ends in a decision: interviews, audit, prototype and a written recommendation.',
    highlights: ['Two weeks', 'Fixed price'],
  },
  {
    id: 'sow',
    name: 'Statement of work',
    category: 'Commercial',
    description:
      'The contract-shaped document: parties, deliverables with acceptance, schedule, fees, change control and signatures.',
    highlights: ['Parties & scope', 'Change control'],
  },
  {
    id: 'estimate',
    name: 'Project estimate',
    category: 'Commercial',
    description:
      'A priced line-item quote with totals, what is included and what is not. Two pages, sent before the proposal.',
    highlights: ['Line items', 'Fixed for 21 days'],
  },
];

/**
 * Each template ships its own look, so the gallery reads like a shelf of
 * different documents instead of one document seventeen times.
 */
const TEMPLATE_THEMES: Record<TemplateId, Partial<Theme>> = {
  blank: { preset: 'slate', accent: '#333A45', pageNumbers: true },
  saqrih: { preset: 'noir', accent: '#8f2d4c', pageNumbers: false, siteUrl: 'www.saqrih.com' },
  service: { preset: 'slate', accent: '#1F4B43', pageNumbers: true },
  retainer: { preset: 'ink', accent: '#2F6B57', pageNumbers: true },
  website: { preset: 'slate', accent: '#24437A', pageNumbers: true },
  ecommerce: { preset: 'noir', accent: '#3E5C76', pageNumbers: false },
  app: { preset: 'slate', accent: '#3B5BDB', pageNumbers: true },
  branding: { preset: 'crimson', accent: '#7A3B4A', pageNumbers: true },
  seo: { preset: 'ink', accent: '#2A7F6A', pageNumbers: true },
  social: { preset: 'crimson', accent: '#C2455E', pageNumbers: true },
  launch: { preset: 'crimson', accent: '#B4432E', pageNumbers: true },
  video: { preset: 'noir', accent: '#8A6A2F', pageNumbers: false },
  migration: { preset: 'slate', accent: '#475569', pageNumbers: true },
  care: { preset: 'ink', accent: '#1B4D3E', pageNumbers: true },
  discovery: { preset: 'slate', accent: '#8A5A2B', pageNumbers: true },
  sow: { preset: 'ink', accent: '#2A3441', pageNumbers: true },
  estimate: { preset: 'slate', accent: '#A03A2A', pageNumbers: true },
};

/** A designed mark per category, drawn in `public/doc/brand`. Light ink so it
 * reads on a dark cover; the noir chrome inverts it on light pages itself. */
const CATEGORY_MARK: Record<TemplateCategory, string> = {
  'Start here': '/doc/brand/mark-start.svg',
  'Website & product': '/doc/brand/mark-product.svg',
  'Brand & design': '/doc/brand/mark-brand.svg',
  'Marketing & growth': '/doc/brand/mark-growth.svg',
  Commercial: '/doc/brand/mark-commercial.svg',
};

/* ------------------------------------------------------- building helpers */

const h = (text: string, level: 1 | 2 | 3 = 1): Block => ({ id: newId(), type: 'heading', text, level });
const p = (text: string, size?: 's' | 'm' | 'l'): Block => ({
  id: newId(),
  type: 'paragraph',
  text,
  ...(size ? { style: { size } } : {}),
});
const ul = (items: string[], ordered = false): Block => ({ id: newId(), type: 'list', items, ordered });
const br = (tone?: PageTone): Block => ({ id: newId(), type: 'pagebreak', ...(tone ? { tone } : {}) });
const cols = (columns: { title?: string; body: string }[]): Block => ({ id: newId(), type: 'columns', columns });
const bullets = (title: string, items: string[]) => ({ title, body: items.map((item) => `• ${item}`).join('\n') });
const table = (columns: string[], rows: string[][], extra: { caption?: string; totalRow?: boolean } = {}): Block => ({
  id: newId('price'),
  type: 'table',
  columns,
  rows,
  ...extra,
});
const note = (title: string, text: string): Block => ({ id: newId(), type: 'callout', title, text });
const quote = (text: string, attribution?: string): Block => ({
  id: newId(),
  type: 'quote',
  text,
  ...(attribution ? { attribution } : {}),
});
const terms = (text: string, heading = 'Terms'): Block => ({ id: newId(), type: 'terms', heading, text });
const sign = (name = 'Your name', role = 'Studio'): Block => ({
  id: newId(),
  type: 'signature',
  name,
  role,
  dateLabel: 'Accepted on',
});
const cover = (input: {
  title: string;
  subtitle?: string;
  kicker?: string;
  meta?: string[];
  logo?: string;
  withDate?: boolean;
}): Block => ({
  id: newId('cover'),
  type: 'cover',
  title: input.title,
  subtitle: input.subtitle,
  ...(input.kicker ? { kicker: input.kicker } : {}),
  ...(input.meta ? { meta: input.meta } : {}),
  ...(input.logo ? { logo: input.logo } : {}),
  ...(input.withDate ? { date: today() } : {}),
});

/** Pages in the built document: the cover plus one per page break. */
export function templatePageCount(doc: Doc): number {
  const breaks = doc.blocks.filter((block) => block.type === 'pagebreak').length;
  return Math.max(1, breaks + 1);
}

/* ------------------------------------------------------------ catalogue */

/**
 * The catalogue proposal, rebuilt page by page from the studio's PDF.
 * The page its content starts on carries that page's tone, which the noir preset
 * uses to paint the masthead, the black statement pages and the white timeline.
 */
function saqrihTemplate(options: { title: string; client?: string }): Doc {
  const doc = base(
    [
      {
        id: newId('cover'),
        type: 'cover',
        title: options.client || 'V2 3D PRINTING',
        subtitle: 'E-commerce product catalogue\nDesign & development',
        kicker: 'Commercial proposal',
        date: today(),
        logo: '/doc/saqrih-logo.png',
        meta: ['Prepared by: Saqrih', 'Project Duration: 2–3 weeks'],
      },

      /* 2 — Introduction & background (white page, beige band, black panel) */
      br('split'),
      h('Introduction & background', 1),
      h('INTRODUCTION', 3),
      p('Saqrih is pleased to submit this proposal to V2 3D Printing for the design and development of a modern e-commerce product catalogue website for its range of 3D-printed toys and products.'),
      p('V2 3D Printing, operating under V2 Company, currently offers a growing collection of custom 3D-printed toys. With an initial catalogue of approximately 20 products, the company requires a simple and visually engaging online platform where customers can easily browse available products, view basic product information and initiate enquiries directly through WhatsApp.'),
      p('Saqrih proposes the development of a responsive WordPress website powered by WooCommerce. Rather than implementing a traditional online checkout and payment gateway, the website will function as an online product catalogue with a “Request a Quote” call-to-action for each product.'),
      p("When a customer selects a product and requests a quotation, they will be redirected to V2 3D Printing's WhatsApp, allowing the sales conversation, customization requirements, pricing, payment arrangements and order confirmation to be handled directly by the V2 team."),
      h('Background', 2),
      p('Based on our discussions, the proposed solution has been developed with reference to:'),
      ul([
        "V2 3D Printing's existing branding and visual identity",
        'Initial catalogue of approximately 20 3D-printed toys/products',
        'Requirement for a simple and visually engaging product catalogue',
        'WooCommerce-based product management',
        'Product-specific WhatsApp quotation enquiries',
        'No online payment gateway or checkout requirement',
        'Easy internal addition and management of future products',
        'Responsive experience across desktop, tablet and mobile',
      ]),

      /* 3 — Objectives & scope (black statement page) */
      br('dark'),
      h('Objectives & scope', 1),
      h('The objectives of this project are:', 2),
      h('Establish a professional online presence', 3),
      p('Create a modern and engaging digital storefront that professionally represents V2 3D Printing and its growing range of 3D-printed products.'),
      h('Showcase the product catalogue', 3),
      p('Provide customers with an easy way to browse available 3D-printed toys through product images, titles and concise descriptions.'),
      h('Generate product enquiries through WhatsApp', 3),
      p('Provide a clear “Request a Quote” action on products, allowing interested customers to continue the enquiry and ordering process directly with V2 3D Printing through WhatsApp.'),
      h('Simplify product management', 3),
      p('Utilize WordPress and WooCommerce to allow authorized V2 personnel to easily add, edit, remove and manage products without requiring technical expertise.'),
      h('Build for future growth', 3),
      p('Develop the website on a scalable WooCommerce structure so additional products, categories and functionality can be introduced as the V2 3D Printing business expands.'),

      /* 4 — Scope of work */
      br('band'),
      h('Scope of work', 1),
      cols([
        bullets('Website & UI/UX', [
          'Custom e-commerce catalogue website design',
          'Responsive desktop, tablet and mobile layouts',
          'V2 3D Printing brand integration',
          'User-friendly product browsing',
          'Modern animations and interactions',
          'Product-focused calls-to-action',
          'WhatsApp quotation integration',
          'SEO-friendly website structure',
        ]),
        bullets('Website content', [
          'Home',
          'Products / Shop',
          'Individual Product Pages',
          'About V2 3D Printing',
          'Contact / WhatsApp Enquiry',
        ]),
      ]),
      cols([
        bullets('WordPress & WooCommerce CMS', [
          'WordPress installation and configuration',
          'WooCommerce installation and configuration',
          'Easy-to-manage product backend',
          'Product creation and editing',
          'Product category management',
          'Product image/media management',
          'Product availability management',
          'General website content management',
        ]),
        bullets('Technical setup', [
          'Domain configuration',
          'Hosting configuration',
          'SSL/HTTPS setup',
          'WhatsApp quotation integration',
          'Website backup configuration',
          'Security configuration',
          'Production deployment',
        ]),
      ]),

      /* 5 — Website information architecture */
      br('band'),
      h('Website information architecture', 1),
      h('HOME', 3),
      ul([
        'Hero / V2 3D Printing Introduction',
        'Featured Products',
        'Product Categories, if applicable',
        'About V2 3D Printing',
        'Why Choose V2',
        'How to Order',
        'WhatsApp Call to Action',
      ]),
      h('PRODUCTS / SHOP', 3),
      ul([
        'Product Catalogue',
        'Product Images',
        'Product Titles',
        'Short Product Descriptions',
        'Product Categories, if applicable',
        'Product Browsing / Filtering',
        'Product Selection',
      ]),
      h('INDIVIDUAL PRODUCT PAGE', 3),
      ul([
        'Product Name',
        'Product Images',
        'Short Description',
        'Additional Product Information, where applicable',
        'Request a Quote',
        'WhatsApp Redirection',
      ]),
      h('ABOUT', 3),
      ul([
        'V2 3D Printing Introduction',
        'Business / Brand Overview',
        '3D Printing Capabilities',
        'Product / Quality Overview',
      ]),
      h('CONTACT', 3),
      ul([
        'WhatsApp Contact',
        'Telephone',
        'Email',
        'Social Media Links',
        'Other Business Information, where applicable',
      ]),

      /* 6 — Proposed UI/UX concept */
      br('band'),
      h('Proposed UI/UX concept', 1),
      h('INITIAL WEBSITE DESIGN CONCEPT', 3),
      p('The proposed visual direction will be developed specifically for V2 3D Printing, reflecting the creative and product-focused nature of the brand and its range of 3D-printed toys.', 'l'),
      p('The website will prioritize strong product imagery, simple navigation and a visually engaging shopping-style experience, allowing visitors to quickly discover and explore available products.', 'l'),
      p('The interface will be designed around a catalogue-first approach, with products presented prominently across the website and clear “Request a Quote” calls-to-action directing customers to WhatsApp.', 'l'),
      p('The proposed concept will establish the overall visual direction, including typography, colors, product presentation, navigation, imagery, spacing, animations and content hierarchy.', 'l'),
      p('Upon project approval, Saqrih will finalize the responsive layouts before development and deployment.', 'l'),

      /* 7 — WordPress & WooCommerce solution (black statement page) */
      br('dark'),
      h('WordPress & WooCommerce solution', 1),
      h('Built for simple product management', 2),
      p("The V2 3D Printing website will be developed using WordPress and WooCommerce, providing a simple and familiar administration environment for managing the company's growing product catalogue."),
      h('No developer required for routine product management', 2),
      p('Authorized V2 personnel will be able to add new products, update existing products, change images and descriptions, organize product categories and manage general website content without requiring ongoing developer involvement.'),
      h('V2 3D Printing will be able to manage:', 2),
      cols([
        bullets('1. Products', [
          'Product title',
          'Product description',
          'Product images',
          'Product categories',
          'Product visibility',
          'Product availability',
          'Additional product information',
        ]),
        bullets('2. Product Categories', [
          'Create categories',
          'Edit categories',
          'Assign products',
          'Organize catalogue structure',
        ]),
        bullets('3. General Website Content', [
          'Text',
          'Images',
          'Contact information',
          'WhatsApp details',
          'Selected website sections',
        ]),
      ]),

      /* 8 — Domain, hosting & email (black page with the studio URL) */
      br('dark-flat'),
      h('Domain, hosting & email', 1),
      cols([
        { title: 'Hosting', body: 'Recommended platform: WordPress-compatible managed hosting' },
        { title: 'Domain', body: 'Proposed domain: To be confirmed\nRegistrar: To be confirmed' },
      ]),
      h('Reason for recommendation', 2),
      ul([
        'WordPress',
        'WooCommerce',
        'SSL/HTTPS',
        'Website backups',
        'CDN where available',
        'Sufficient storage for product imagery',
        'Security features',
        'Future catalogue expansion',
      ]),
      h('Note', 2),
      p("Domain and hosting fees are third-party charges and are subject to the selected provider's pricing and renewal terms."),
      p('Once you know whether V2 already owns a domain or hosting, we can make this exact.'),

      /* 9 — Client inputs & content requirements */
      br('band'),
      h('Client inputs & content requirements', 1),
      h('Information required from V2 3D Printing', 2),
      cols([
        bullets('Company', [
          'Company / brand introduction',
          'Contact information',
          'WhatsApp number',
          'Email address, if applicable',
          'Social media links, if applicable',
          'Business information required for the website',
        ]),
        bullets('Branding', [
          'V2 3D Printing logo',
          'Brand guidelines, if available',
          'Corporate / brand colors',
          'Existing marketing materials',
          'Preferred visual references, if available',
        ]),
      ]),
      cols([
        bullets('Products', [
          'For the initial approximately 20 products:',
          'Product names',
          'Product images',
          'Short descriptions',
          'Product categories, if applicable',
          'Product variations/options, if applicable',
          'Any additional information to be displayed',
          'Product availability information, if required',
        ]),
        bullets('Website content', [
          'Final company introduction',
          'About content',
          'Contact details',
          'WhatsApp number',
          'Approved product content',
          'Images and other approved media',
        ]),
      ]),
      p('Saqrih can assist with structuring and formatting supplied content for website presentation. Extensive copywriting, professional product photography, 3D rendering, videography or creation of additional marketing assets may be quoted separately where required.'),

      /* 10 — Security & quality */
      br('band'),
      h('Security & quality', 1),
      cols([
        bullets('Secure development', [
          'WordPress security best practices',
          'HTTPS / SSL configuration',
          'Secure administrator configuration',
          'Input validation and sanitization',
          'WooCommerce security configuration',
          'Plugin/dependency review',
          'Backup configuration',
          'Appropriate user permissions',
        ]),
        bullets('Performance', [
          'Image optimization',
          'Browser caching',
          'Basic performance optimization',
          'Mobile optimization',
          'Clean WordPress configuration',
          'CDN configuration where supported by hosting',
        ]),
      ]),
      h('Testing', 2),
      ul([
        'Desktop testing',
        'Mobile testing',
        'Tablet testing',
        'Cross-browser testing',
        'Product catalogue testing',
        'Product page testing',
        'WhatsApp quotation flow testing',
        'WooCommerce CMS testing',
        'Responsive testing',
        'Pre-launch backup',
        'Final launch verification',
      ]),

      /* 11 — Methodology & timeline (the one white page) */
      br('light'),
      h('Methodology & timeline', 1),
      h('The project will be carried out using the following steps:', 2),
      cols([{ title: 'Discovery & Planning', body: '' }, { title: 'UI/UX Design', body: '' }]),
      cols([{ title: 'Development & Integration', body: '' }, { title: 'Deployment & Launch', body: '' }]),
      h('Project timeline', 2),
      table(
        ['Stage', 'Activity', 'Duration'],
        [
          ['Stage 1', 'Discovery & Content Collection', 'Week 1'],
          ['Stage 2', 'UI/UX Design & Approval', 'Week 1'],
          ['Stage 3', 'WordPress & WooCommerce Setup', 'Week 1'],
          ['Stage 4', 'Website Development', 'Weeks 2'],
          ['Stage 5', 'Initial Product Catalogue Integration', 'Weeks 2'],
          ['Stage 6', 'WhatsApp Integration, Testing & Revisions', 'Weeks 2 - 3'],
          ['Stage 7', 'Deployment, Training & Handover', 'Weeks 2 - 3'],
        ],
        {
          caption:
            'The estimated project duration is approximately 2–3 weeks from project initiation, subject to timely receipt of product information, images, approvals and feedback from V2 3D Printing.',
        },
      ),

      /* 12 — Deliverables & handover */
      br('band'),
      h('Deliverables & handover', 1),
      cols([
        bullets('Design', [
          'Website information architecture',
          'Custom UI/UX',
          'V2 3D Printing branding integration',
          'Responsive website layouts',
          'Product catalogue interface',
          'Final approved designs',
        ]),
        bullets('Technical setup', [
          'WordPress installation',
          'WooCommerce installation and configuration',
          'Domain configuration, where applicable',
          'Hosting configuration, where applicable',
          'SSL configuration',
          'WhatsApp quotation integration',
          'Basic security configuration',
          'Backup configuration',
        ]),
      ]),
      cols([
        bullets('WordPress development', [
          'Home page',
          'Product catalogue / Shop',
          'Individual product pages',
          'About section/page',
          'Contact / WhatsApp functionality',
          'Initial catalogue setup for approximately 20 products',
          'Product category functionality',
          'WooCommerce product management',
          'Responsive implementation',
        ]),
        bullets('Launch & handover', [
          'Production deployment',
          'Administrator training',
          'WordPress/WooCommerce credentials',
          'Website/project files',
          'Basic documentation',
          'Post-launch support',
          'Full website handover',
        ]),
      ]),
      p('Upon completion and settlement of the project, V2 3D Printing will receive administrative access and control of the website and applicable hosting environment.'),

      /* 13 — Engagement & payment */
      br('band'),
      h('Engagement & payment', 1),
      p("Any functionality requested outside the agreed scope will first be documented and quoted through a change request. No additional charge will be incurred without V2 3D Printing's approval."),
      h('Payment schedule', 2),
      table(
        ['%', 'Schedule detail'],
        [
          ['50%', 'Project initiation'],
          ['30%', 'Design Approval & Development Completion'],
          ['20%', 'Production Launch & Handover'],
        ],
      ),

      /* 14 — Assumptions, exclusions & warranty */
      br('band'),
      h('Assumptions, exclusions & warranty', 1),
      p('30 days post-launch defect warranty for defects relating to functionality delivered under the agreed scope.'),
      p('Upon handover, V2 may choose to manage the WordPress website internally using the training provided by Saqrih.'),
      p('Alternatively, Saqrih can provide ongoing website maintenance, content updates, security updates, backups and technical support under a separate maintenance agreement.'),
      cols([
        bullets('Included', [
          'Website UI/UX design',
          'WordPress development',
          'WooCommerce catalogue functionality',
          'Initial setup of up to approximately 20 products',
          'Product catalogue / shop',
          'Individual product pages',
          'Product category functionality',
          'WhatsApp Request-a-Quote integration',
          'Responsive development',
          'Domain/hosting configuration, where agreed',
          'SSL configuration',
          'Deployment',
          'Administrator training',
          'Agreed revision rounds',
        ]),
        bullets('Excluded', [
          'Online payment gateway integration',
          'Online card/payment processing',
          'Automated checkout/payment workflow',
          'Delivery/courier API integrations',
          'Inventory/ERP integrations',
          'CRM integrations',
          'Advanced custom web applications',
          'Professional product photography/video',
          '3D modelling or product design',
          'Extensive copywriting',
          'Professional Arabic translation',
          'SEO campaigns',
          'Paid advertising',
          'Paid third-party plugins/software unless specifically included',
          'New functionality outside the agreed scope',
        ]),
      ]),
      /* The lists above fill the section page; the responsibilities get their
         own page so they keep a heading and breathing room instead of being
         orphaned at the bottom of the previous one. */
      br('band'),
      h('Client responsibilities', 1),
      cols([
        bullets('Company', [
          'Final approved company/brand content',
          'Accurate contact information',
          'WhatsApp business/contact number',
          'Product names',
          'Product descriptions',
        ]),
        bullets('Products', [
          'Product images',
          'Product categories/information',
          'Timely approvals',
          'Domain/hosting payments, where applicable',
        ]),
      ]),
    ],
    {
      preset: 'noir',
      accent: '#8f2d4c',
      pageNumbers: false,
      footerLabel: today(),
      siteUrl: 'www.saqrih.com',
    },
  );

  return doc;
}

/* ------------------------------------------------------- shared fragments */

function studioCover(title: string, client: string, tagline: string): Block {
  return cover({
    title,
    subtitle: `${tagline}\nPrepared for ${client}`,
    meta: ['Prepared by', today(), 'Valid for 30 days'],
  });
}

function paymentNote(text: string): Block {
  return note('Payment', text);
}

/* ------------------------------------------------------------- templates */

function serviceTemplate(options: { title: string; client?: string }): Doc {
  const client = options.client || 'Your client';
  return base(
    [
      studioCover(options.title || 'Brand system engagement', client, 'Design & build'),

      br('light'),
      h('The situation', 1),
      p(`Two paragraphs on what is actually happening inside ${client} — in their language, not ours. If they nod while reading this page, everything after it is already trusted.`),
      quote('The line from the kickoff call that reframed the problem.', 'Workshop, week one'),
      cols([
        { title: 'What we heard', body: `Volume is up, but the team is rebuilding the same screens for every campaign, and the brand looks different in each one.` },
        { title: 'What we propose', body: 'One system of components, tokens and rules, documented well enough for your team to extend it without us.' },
      ]),

      br('light'),
      h('Scope of work', 1),
      cols([
        bullets('Discovery', [
          'Stakeholder interviews (up to six)',
          'Audit of the current site and collateral',
          'Competitive review',
          'Written point of view',
        ]),
        bullets('Design system', [
          'Type scale and colour tokens',
          'Core components with states',
          'Page templates',
          'Documentation site',
        ]),
      ]),
      h('What is not included', 2),
      p('Photography, illustration, copywriting beyond the agreed pages, animation, and any work on systems we do not control. Those are quoted separately and never start without written approval.'),

      br('light'),
      h('Investment', 1),
      table(
        ['Phase', 'What you get', 'Investment'],
        [
          ['Discovery', 'Audit, interviews, positioning', '$4,200'],
          ['Design system', 'Components, tokens, documentation', '$9,800'],
          ['Build & handover', 'Implementation, docs, 30-day support', '$6,500'],
        ],
        { totalRow: true, caption: 'All figures in USD, excluding tax. Fixed fee, not an estimate.' },
      ),
      paymentNote('50% on signature, 50% on handover. Invoices are due within 14 days.'),
      h('Timeline', 2),
      table(
        ['Weeks', 'Activity', 'You receive'],
        [
          ['1–2', 'Discovery and point of view', 'Workshop notes, audit, recommendation'],
          ['3–6', 'Design system and screens', 'Weekly review links, component library'],
          ['7–8', 'Build, QA and handover', 'Documentation, walkthrough, support window'],
        ],
      ),

      br('dark'),
      h('Why this shape', 1),
      p('A fixed fee across three phases, each of which ends in something you can look at. If the recommendation in discovery says the build is not worth doing, we say so, and phase three never starts.'),
      p('You own everything: files, components, documentation and the accounts they live in. There is no lock-in and no licence fee.'),

      h('Next step', 2),
      p('Reply with a yes and we send the agreement and the first invoice the same day. If a line in here is wrong, tell us which one and we will fix it before anything is signed.'),
      terms('Fixed fee, valid for 30 days. Scope changes are quoted separately and never start without written approval.'),
      sign(),
    ],
  );
}

function retainerTemplate(options: { title: string; client?: string }): Doc {
  const client = options.client || 'Your client';
  return base(
    [
      cover({
        title: options.title || 'Design & engineering retainer',
        subtitle: `A monthly retainer for ${client}`,
        meta: ['Prepared by', today(), 'Rolling, 30 days notice'],
      }),

      br('light'),
      h('What the retainer covers', 1),
      p('A steady, predictable amount of senior design and engineering time each month — booked in advance, so it is never squeezed between other projects.'),
      ul([
        'Up to 40 hours of design and build time per month',
        'A weekly 30-minute review with your team',
        'Same-day answers in a shared channel',
        'Rollover of up to 8 unused hours',
      ]),
      h('Monthly bands', 2),
      table(
        ['Monthly hours', 'Best for', 'Rate'],
        [
          ['20 hours', 'One product line, steady cadence', '$3,400 / mo'],
          ['40 hours', 'Two workstreams running in parallel', '$6,200 / mo'],
          ['60 hours', 'A full roadmap with a deadline', '$8,900 / mo'],
        ],
        { caption: 'Billed monthly in advance. Cancel any time with 30 days notice.' },
      ),

      br('light'),
      h('How the queue works', 1),
      cols([
        { title: 'Week one', body: 'We agree the queue: what is in, what waits, and what needs a decision from you.' },
        { title: 'Every week', body: 'A short review, a written summary, and the next queue agreed before Friday.' },
        { title: 'Every month', body: 'A one-page report: hours used, work shipped, and what the next month should protect.' },
      ]),
      h('What is not covered', 2),
      ul([
        'Third-party licences, stock assets, fonts and hosting',
        'Production-grade copywriting beyond interface text',
        'On-site workshops outside the agreed city',
        'Emergency work outside working hours, unless agreed in advance',
      ]),
      terms('Invoices are issued on the first of each month and are due within 14 days. Unused hours roll over once and then expire. Either side may end the retainer with 30 days written notice.'),
      sign(),
    ],
  );
}

function websiteTemplate(options: { title: string; client?: string }): Doc {
  const client = options.client || 'Your client';
  return base(
    [
      cover({
        title: options.title || 'Website design & development',
        subtitle: `A marketing site for ${client}\nDesign, build and launch`,
        kicker: 'Proposal',
        meta: ['Prepared by', today(), 'Timeline: 6–8 weeks'],
      }),

      br('light'),
      h('The brief', 1),
      p(`${client} needs a site that explains the offer in one screen and gives the sales team something to send that does not need a follow-up call to make sense.`),
      cols([
        { title: 'What we heard', body: 'Traffic arrives from ads and referrals, but visitors cannot tell the products apart and leave before the pricing page.' },
        { title: 'What we propose', body: 'A short, fast marketing site: one page per product line, a proof section, and a clear enquiry path measured end to end.' },
      ]),
      h('Success looks like', 2),
      cols([
        { title: '01', body: 'A visitor understands the offer without scrolling past the first screen.' },
        { title: '02', body: 'Every product line has a page that ranks for its own name.' },
        { title: '03', body: 'Enquiries arrive in one inbox, with the page they came from attached.' },
      ]),

      br('light'),
      h('Scope of work', 1),
      cols([
        bullets('Design', [
          'Sitemap and wireframes',
          'Visual direction, two options',
          'Responsive layouts for every template',
          'Interaction and motion notes',
          'Two rounds of revision per template',
        ]),
        bullets('Build', [
          'Component-based front end',
          'CMS for pages, posts and products',
          'Forms with spam protection',
          'Analytics and conversion events',
          'Performance and accessibility pass',
        ]),
      ]),
      h('Pages included', 2),
      table(
        ['Page', 'Purpose', 'Templates'],
        [
          ['Home', 'Positioning, proof and the main call to action', '1'],
          ['Product lines', 'One page per line, with specs and pricing', '3–6'],
          ['About', 'Team, story and credentials', '1'],
          ['Insights', 'Articles that support search', '2'],
          ['Contact', 'Form, map, and direct details', '1'],
        ],
        { caption: 'Additional pages are quoted at a flat rate per template, never by the hour.' },
      ),

      br('light'),
      h('Investment', 1),
      table(
        ['Phase', 'Includes', 'Investment'],
        [
          ['Strategy & UX', 'Sitemap, wireframes, content plan', '$4,800'],
          ['Design', 'Visual direction and every template', '$7,600'],
          ['Build & launch', 'Front end, CMS, QA, deployment', '$11,400'],
        ],
        { totalRow: true, caption: 'Fixed fee in USD, excluding tax, stock photography and third-party licences.' },
      ),
      paymentNote('40% on signature, 40% at design approval, 20% on launch.'),
      h('Timeline', 2),
      table(
        ['Weeks', 'Activity'],
        [
          ['1', 'Kickoff, content audit, sitemap sign-off'],
          ['2–3', 'Wireframes, visual direction, first review'],
          ['4–5', 'Template design and build'],
          ['6', 'Content load, QA, performance pass'],
          ['7–8', 'Launch, redirects, training and handover'],
        ],
      ),

      br('dark'),
      h('Launch & handover', 1),
      p('We deploy, watch the first 48 hours, and hand over a short document covering how to edit pages, where the analytics live and what to do if something breaks.'),
      ul([
        'DNS and hosting configured with SSL',
        'Redirect map for every old URL',
        'Analytics and search console verified',
        'Training session recorded for your team',
        '30 days of post-launch support included',
      ]),
      terms('Fixed fee, 30-day validity. Content supplied by the client; delays in content shift the launch date, not the fee. Excludes copywriting, photography and paid media.'),
      sign(),
    ],
  );
}

function ecommerceTemplate(options: { title: string; client?: string }): Doc {
  const client = options.client || 'Your client';
  return base(
    [
      cover({
        title: options.title || 'ECOMMERCE STORE',
        subtitle: 'Catalogue, checkout and handover\nDesign & build',
        kicker: 'Commercial proposal',
        withDate: true,
        meta: ['Prepared by', 'Launch: 6 weeks', 'Catalogue: 40 products'],
      }),

      br('split'),
      h('Introduction', 1),
      p(`${client} sells a small, considered range and loses orders in the gap between the product page and a reply. This proposal replaces that gap with a store that takes payment, tracks stock and lets the team add products without help.`),
      p('The build is catalogue-first: strong product photography, short specifications, and a checkout that works on a phone in one hand. Every page is editable from an admin screen your team can learn in an afternoon.'),

      br('dark'),
      h('Objectives', 1),
      h('Sell without a conversation', 3),
      p('A customer can choose a variant, pay and receive an order confirmation without waiting for a reply.'),
      h('Look like the product', 3),
      p('Photography and typography carry the store. Nothing decorative competes with the catalogue.'),
      h('Run by the team', 3),
      p('Products, prices, stock and collections are managed by your staff, with a short written guide and a training call.'),

      br('band'),
      h('Scope of work', 1),
      cols([
        bullets('Storefront', [
          'Home with featured collections',
          'Collection and filter pages',
          'Product page with variants',
          'Cart and checkout configuration',
          'Search and account basics',
          'Mobile-first layouts',
        ]),
        bullets('Commerce', [
          'Payment provider setup',
          'Shipping zones and rates',
          'Tax configuration',
          'Order emails and templates',
          'Discount codes',
          'Abandoned cart reminder',
        ]),
      ]),
      cols([
        bullets('Operations', [
          'Product import for the initial range',
          'Collection structure',
          'Inventory tracking',
          'Order management walkthrough',
          'Returns policy pages',
        ]),
        bullets('Platform', [
          'Domain and SSL',
          'Backups and staging site',
          'Analytics and e-commerce events',
          'Speed and image optimisation',
          'Production launch',
        ]),
      ]),

      br('band'),
      h('Catalogue structure', 1),
      table(
        ['Level', 'Example', 'Count'],
        [
          ['Collection', 'Toys, desktop, gifts', '4–6'],
          ['Product', 'Individual SKU with variants', 'up to 40'],
          ['Variant', 'Size, colour or finish', '1–5 each'],
        ],
        { caption: 'The initial import covers up to 40 products. Additional products are added by your team after training.' },
      ),
      h('Product page anatomy', 2),
      ul([
        'Gallery with zoom and thumbnails',
        'Title, price and availability',
        'Variant selector',
        'Short description and specification table',
        'Shipping and returns summary',
        'Related products',
        'Add to cart, sticky on mobile',
      ]),

      br('light'),
      h('Investment', 1),
      table(
        ['Phase', 'Includes', 'Investment'],
        [
          ['Setup & structure', 'Platform, theme, collections, payments', '$5,400'],
          ['Design', 'Home, collection, product, checkout', '$6,800'],
          ['Catalogue & launch', '40 products, QA, training, launch', '$4,200'],
        ],
        { totalRow: true, caption: 'USD, excluding tax, platform subscription, photography and paid apps.' },
      ),
      paymentNote('50% on signature, 30% at design approval, 20% on launch.'),

      br('band'),
      h('Timeline', 1),
      table(
        ['Week', 'Stage', 'Output'],
        [
          ['1', 'Setup and structure', 'Platform, domain, collection tree'],
          ['2–3', 'Design', 'Home, collection and product templates'],
          ['4', 'Build', 'Theme build, checkout, shipping and tax'],
          ['5', 'Catalogue', 'Products imported, copy and photography placed'],
          ['6', 'QA and handover', 'Mobile pass, training, launch'],
        ],
      ),
      h('Exclusions', 2),
      cols([
        bullets('Not included', [
          'Product photography or video',
          'Copywriting for product descriptions',
          'Paid advertising or email campaigns',
          'Third-party app subscriptions',
          'ERP or warehouse integrations',
        ]),
        bullets('Your inputs', [
          'Brand assets and fonts',
          'Product images and specifications',
          'Shipping and returns policy',
          'Payment provider account',
          'One decision-maker for sign-off',
        ]),
      ]),

      br('dark-flat'),
      h('After launch', 1),
      p('Thirty days of defect support is included. After that, the store is yours to run, or you can move onto the care plan for updates, backups and monitoring.'),
      terms('Fixed fee, valid for 30 days. Platform subscriptions and transaction fees are billed by the provider directly. Scope outside this document is quoted before any work starts.'),
      sign(),
    ],
    { preset: 'noir', accent: '#3E5C76', pageNumbers: false, footerLabel: today() },
  );
}

function appTemplate(options: { title: string; client?: string }): Doc {
  const client = options.client || 'Your client';
  return base(
    [
      cover({
        title: options.title || 'Mobile product build',
        subtitle: `iOS and Android for ${client}\nDesign, build and release`,
        kicker: 'Proposal',
        meta: ['Prepared by', today(), 'Release: 10–12 weeks'],
      }),

      br('light'),
      h('The product', 1),
      p(`${client} wants the core job — booking, ordering, tracking, whatever it is — to happen on a phone in under a minute. This proposal covers that one job properly, then everything needed to ship it to both stores.`),
      cols([
        { title: 'In scope', body: 'One core flow, accounts, notifications, offline-tolerant reads, analytics, store submission for iOS and Android.' },
        { title: 'Out of scope', body: 'A separate admin app, tablet-specific layouts, wearable or TV clients, and any platform the brief does not name.' },
      ]),
      h('Success measures', 2),
      ul([
        'Core job completed in under 60 seconds by a first-time user',
        'Crash-free sessions above 99.5% in the first month',
        'Store review passed without a rejection round',
        'Analytics answering: who returns, and why they leave',
      ]),

      br('light'),
      h('Scope by phase', 1),
      table(
        ['Phase', 'Work', 'Weeks'],
        [
          ['Discovery', 'Flows, prototype, technical spike', '2'],
          ['Design', 'Screens, states, design system', '2–3'],
          ['Build', 'App, API integration, notifications', '5–6'],
          ['Release', 'QA, store assets, submission', '1–2'],
        ],
      ),
      h('Technical approach', 2),
      cols([
        bullets('App', [
          'Single codebase for iOS and Android',
          'Native modules where the experience needs them',
          'Secure token storage and biometric unlock',
          'Deep links and push notifications',
        ]),
        bullets('Backend', [
          'API integration with your existing services',
          'Environment separation: dev, staging, production',
          'Error and performance monitoring',
          'Release pipeline with staged rollouts',
        ]),
      ]),

      br('band'),
      h('Release plan', 1),
      p('Everything is built against a staging build on TestFlight and Google internal testing. Your team uses it for a week before submission, so feedback arrives while it can still change the release.'),
      table(
        ['Milestone', 'Deliverable', 'Sign-off'],
        [
          ['Prototype', 'Clickable core flow', 'Yes'],
          ['Design', 'Every screen and state', 'Yes'],
          ['Beta', 'Store builds for internal testing', 'Yes'],
          ['Submission', 'Store listings, screenshots, privacy labels', 'Yes'],
          ['Launch', 'Production release and monitoring', 'No'],
        ],
      ),

      br('dark'),
      h('Investment', 1),
      table(
        ['Phase', 'Investment'],
        [
          ['Discovery & prototype', '$6,400'],
          ['Design system and screens', '$9,200'],
          ['Build and integration', '$18,600'],
          ['QA and store release', '$4,800'],
        ],
        { totalRow: true, caption: 'USD, excluding tax, Apple and Google developer accounts ($99/yr and $25 one-off).' },
      ),
      p('Third-party services — push, analytics, crash reporting — are billed at cost and stay in your accounts.'),
      terms('Fixed fee per phase. Each phase starts after written approval of the one before it. App store decisions rest with Apple and Google; we handle one resubmission at no charge.'),
      sign(),
    ],
  );
}

function brandingTemplate(options: { title: string; client?: string }): Doc {
  const client = options.client || 'Your client';
  return base(
    [
      cover({
        title: options.title || 'Brand identity system',
        subtitle: `A complete identity for ${client}\nStrategy, design and rollout`,
        kicker: 'Proposal',
        meta: ['Prepared by', today(), 'Timeline: 5 weeks'],
      }),

      br('light'),
      h('The starting point', 1),
      p(`${client} has outgrown the logo drawn in a hurry. The name is known; the identity is not consistent anywhere it appears — signage, packaging, invoices, social.`),
      p('This engagement produces one coherent system: a mark, type, colour, a small set of rules, and the files to apply it without needing us again.'),
      quote('A brand is not a logo. It is the shortest distance between what you are and what someone remembers about you.'),

      br('light'),
      h('What you receive', 1),
      cols([
        bullets('Core identity', [
          'Primary and secondary marks',
          'Monogram and favicon',
          'Typeface selection and scale',
          'Colour palette with contrast pairs',
          'Photography and illustration direction',
        ]),
        bullets('Applications', [
          'Stationery and invoice templates',
          'Social avatars and post templates',
          'Packaging or label layout',
          'Signage and vehicle guidance',
          'One-page brand guide (PDF)',
        ]),
      ]),
      h('Rounds included', 2),
      table(
        ['Stage', 'Concepts', 'Rounds'],
        [
          ['Direction', '2 routes', '1'],
          ['Mark', '3 refinements of the chosen route', '2'],
          ['Applications', 'Every listed item', '2'],
        ],
        { caption: 'A round is one consolidated set of feedback. Additional rounds are billed at a flat day rate.' },
      ),

      br('band'),
      h('Rollout plan', 1),
      table(
        ['Week', 'Activity', 'You receive'],
        [
          ['1', 'Audit, positioning, moodboards', 'Two written directions'],
          ['2', 'Mark exploration', 'Concept boards'],
          ['3', 'Refinement and type', 'Chosen mark in context'],
          ['4', 'Applications', 'Every listed item'],
          ['5', 'Guide and handover', 'Files, guide, walkthrough'],
        ],
      ),
      h('Files delivered', 2),
      ul([
        'Vector masters in SVG, EPS and PDF',
        'Raster exports at screen and print sizes',
        'Colour values in HEX, RGB and CMYK with Pantone matches',
        'Fonts licensed in your name, with the licence receipt',
        'Editable templates for the applications listed',
      ]),

      br('light'),
      h('Investment', 1),
      table(
        ['Phase', 'Investment'],
        [
          ['Strategy & direction', '$3,600'],
          ['Identity design', '$7,400'],
          ['Applications and guide', '$4,900'],
        ],
        { totalRow: true, caption: 'USD, excluding tax. Font licences and print production are billed separately at cost.' },
      ),
      paymentNote('50% on signature, 50% on delivery of the final files.'),
      terms('Copyright transfers on final payment. We keep the right to show the work in our portfolio unless you ask otherwise in writing.'),
      sign(),
    ],
    { preset: 'crimson', accent: '#7A3B4A' },
  );
}

function seoTemplate(options: { title: string; client?: string }): Doc {
  const client = options.client || 'Your client';
  return base(
    [
      cover({
        title: options.title || 'Search & content growth',
        subtitle: `A 90-day SEO programme for ${client}\nTechnical, content and reporting`,
        kicker: 'Proposal',
        meta: ['Prepared by', today(), 'First review: 30 days'],
      }),

      br('light'),
      h('Where you are', 1),
      p(`${client} ranks for the brand name and very little else. The pages that should win commercial searches are thin, slow, or not indexed at all — and nobody can tell which of those is true from the current reporting.`),
      cols([
        { title: 'Diagnosis', body: 'Crawl issues, duplicate templates, missing schema, and product pages without unique copy.' },
        { title: 'Opportunity', body: 'A small set of high-intent searches the sales team already hears on calls, each with a page that answers them.' },
      ]),
      h('Targets for 90 days', 2),
      table(
        ['Metric', 'Baseline', 'Day 90'],
        [
          ['Indexed pages', 'TBC', 'Every canonical page'],
          ['Non-brand clicks / mo', 'TBC', '+40%'],
          ['Enquiry form starts', 'TBC', '+25%'],
          ['Core Web Vitals', 'Fails LCP', 'Passes on mobile'],
        ],
        { caption: 'Baselines are confirmed in week one from Search Console. Targets are set against that data, not this placeholder.' },
      ),

      br('light'),
      h('The programme', 1),
      h('Month one — foundations', 2),
      ul([
        'Technical audit and prioritised fix list',
        'Search Console and analytics verified',
        'Keyword map: one page per intent',
        'Internal linking plan',
      ]),
      h('Month two — content', 2),
      ul([
        'Rewrite the six highest-intent pages',
        'Four supporting articles, edited by a human',
        'Schema for products, FAQs and organisation',
        'Image and template performance work',
      ]),
      h('Month three — compounding', 2),
      ul([
        'Link acquisition from relevant directories and partners',
        'Refresh pages that are close to page one',
        'Conversion pass on the pages that now receive traffic',
        'Handover playbook for the next quarter',
      ]),

      br('band'),
      h('How we report', 1),
      p('One page, monthly, in plain language: what changed, what moved, what we got wrong and what is next. No dashboards to log into, no vanity charts.'),
      cols([
        { title: 'Included each month', body: 'Rank movement on the tracked set, clicks and impressions, enquiries, and the work shipped.' },
        { title: 'Escalations', body: 'Anything that needs a decision from you is raised in the monthly call, not buried in a document.' },
      ]),
      h('What we need from you', 2),
      ul([
        'Access to Search Console, analytics and the CMS',
        'One person who can approve copy within three working days',
        'Sales call themes, so the content answers real questions',
      ]),

      br('light'),
      h('Investment', 1),
      table(
        ['Item', 'Detail', 'Fee'],
        [
          ['Technical audit', 'One-off, week one', '$1,800'],
          ['Monthly programme', 'Months 1–3', '$2,400 / mo'],
          ['Content production', 'Up to 6 pieces per month', 'Included'],
        ],
        { totalRow: true, caption: 'USD, excluding tax and any paid media. Minimum term: three months.' },
      ),
      terms('Three-month minimum, then monthly. Either side may end with 30 days notice. Rankings are not guaranteed; the work and the reporting are.'),
      sign(),
    ],
    { preset: 'ink', accent: '#2F6B57' },
  );
}

function socialTemplate(options: { title: string; client?: string }): Doc {
  const client = options.client || 'Your client';
  return base(
    [
      cover({
        title: options.title || 'Social media management',
        subtitle: `A monthly content retainer for ${client}\nStrategy, production and reporting`,
        kicker: 'Proposal',
        meta: ['Prepared by', today(), 'Rolling monthly'],
      }),

      br('light'),
      h('What this retainer is', 1),
      p('A consistent presence on the channels that matter, produced on a schedule, reviewed by you before anything is published, and measured honestly afterwards.'),
      cols([
        { title: 'Channels', body: 'Two platforms to start. More can be added once the cadence holds.' },
        { title: 'Cadence', body: 'Twelve posts a month: eight static, four short-form video.' },
      ]),
      h('Monthly deliverables', 2),
      table(
        ['Item', 'Quantity', 'Notes'],
        [
          ['Static posts', '8', 'Designed, captioned, scheduled'],
          ['Short-form video', '4', 'Edited from supplied or shot footage'],
          ['Stories', '8', 'Lightweight, same-day'],
          ['Monthly report', '1', 'Reach, saves, enquiries, learnings'],
        ],
      ),

      br('light'),
      h('How the month runs', 1),
      table(
        ['Week', 'Work', 'You receive'],
        [
          ['1', 'Planning: themes, hooks, calendar', 'Approval pack'],
          ['2', 'Production: design and edit', 'Review folder'],
          ['3', 'Scheduling, publishing, replies', 'Live posts'],
          ['4', 'Report and a short call', 'One-page report'],
        ],
      ),
      h('Approvals', 2),
      p('Everything is approved in writing before scheduling. If feedback arrives after a post is scheduled, we can hold it, but not guarantee a same-day change.'),

      br('band'),
      h('Investment', 1),
      table(
        ['Package', 'Includes', 'Monthly'],
        [
          ['Essentials', '8 static posts, 4 stories, report', '$1,400'],
          ['Standard', '12 posts with 4 videos, stories, replies', '$2,400'],
          ['Plus', 'Standard plus one shoot day per month', '$3,800'],
        ],
        { caption: 'USD, billed monthly in advance. Ad spend is separate and paid directly by you.' },
      ),
      h('Not included', 2),
      ul([
        'Paid media management and ad spend',
        'Influencer sourcing or negotiation',
        'Photography beyond the agreed shoot days',
        'Community management outside working hours',
      ]),
      terms('Monthly, cancel with 30 days notice. Content produced but not yet published at cancellation is invoiced.'),
      sign(),
    ],
  );
}

function launchTemplate(options: { title: string; client?: string }): Doc {
  const client = options.client || 'Your client';
  return base(
    [
      cover({
        title: options.title || 'Launch campaign',
        subtitle: `A four-week launch for ${client}\nCreative, channels and measurement`,
        kicker: 'Proposal',
        meta: ['Prepared by', today(), 'Launch date: TBC'],
      }),

      br('light'),
      h('The launch', 1),
      p(`One product, one date, four weeks of noise. The campaign has to make a specific audience aware, interested and able to buy on the day — not simply "raise awareness".`),
      note('Decision needed', 'Confirm the launch date before creative starts. Every milestone below is counted backwards from it.'),
      h('Audience', 2),
      cols([
        { title: 'Primary', body: 'People who already follow the brand and have bought before. Warm, cheap to reach, most likely to convert on day one.' },
        { title: 'Secondary', body: 'Lookalike audience built from the customer list, reached through paid social and search.' },
      ]),

      br('light'),
      h('Channels and budget', 1),
      table(
        ['Channel', 'Role', 'Budget'],
        [
          ['Paid social', 'Awareness and retargeting', '$6,000'],
          ['Search', 'Capture demand on launch day', '$3,000'],
          ['Email', 'Warm list, three sends', '$0'],
          ['Creative production', 'Film, stills, cutdowns', '$4,500'],
          ['Landing page', 'Build and analytics', '$2,000'],
        ],
        { totalRow: true, caption: 'Media budget is illustrative and paid directly to the platforms. Fees are separate.' },
      ),
      h('Creative needed', 2),
      ul([
        'One 30-second film and three 10-second cutdowns',
        'Six stills for paid social',
        'Three email layouts',
        'A landing page with one call to action',
      ]),

      br('band'),
      h('Milestones', 1),
      table(
        ['When', 'Milestone', 'Owner'],
        [
          ['T-28 days', 'Brief approved, date locked', 'You'],
          ['T-21 days', 'Creative concepts approved', 'Both'],
          ['T-14 days', 'Assets delivered, landing page live', 'Us'],
          ['T-7 days', 'Audiences built, tracking verified', 'Us'],
          ['T-0', 'Launch, daily monitoring', 'Us'],
          ['T+14 days', 'Report and next-step recommendation', 'Us'],
        ],
      ),

      br('dark'),
      h('Measurement', 1),
      p('One dashboard, agreed before launch: spend, reach, click-through, cost per acquisition and revenue. Reviewed weekly while the campaign runs, once at the end.'),
      h('Investment', 2),
      table(
        ['Item', 'Fee'],
        [
          ['Strategy and planning', '$2,400'],
          ['Creative production', '$4,500'],
          ['Landing page build', '$2,000'],
          ['Campaign management', '$2,600'],
        ],
        { totalRow: true, caption: 'Fees in USD, excluding tax and media spend.' },
      ),
      terms('Media budget is held by you and paid to the platforms. Fees are invoiced 50% on signature and 50% at launch.'),
      sign(),
    ],
  );
}

function videoTemplate(options: { title: string; client?: string }): Doc {
  const client = options.client || 'Your client';
  return base(
    [
      cover({
        title: options.title || 'VIDEO PRODUCTION',
        subtitle: 'One shoot day\nFilm, stills and cutdowns',
        kicker: 'Proposal',
        withDate: true,
        meta: ['Prepared by', 'Shoot: TBC', 'Delivery: 3 weeks'],
      }),

      br('split'),
      h('The treatment', 1),
      p(`A single day at ${client}'s site, shot documentary-style: real people, real process, no scripted dialogue. The edit carries the story; the sound design makes it feel made, not filmed.`),
      p('Everything is delivered in the formats the channels actually need — vertical, square and landscape — from the same day of footage, so nothing is re-shot later for a different aspect ratio.'),
      quote('Show the work. The claim is stronger when the viewer can see how it is made.'),

      br('dark'),
      h('The shoot day', 1),
      table(
        ['Block', 'Coverage', 'Duration'],
        [
          ['Setup and lighting', 'Walkthrough with the director', '1 h'],
          ['Interviews', 'Two speakers, two angles', '2 h'],
          ['Process', 'Hands, machines, detail', '2 h'],
          ['B-roll', 'Space, people, atmosphere', '2 h'],
          ['Pickups', 'Anything missed', '1 h'],
        ],
        { caption: 'A second day can be added at the day rate if the coverage list grows.' },
      ),
      h('Kit and crew', 2),
      cols([
        bullets('Crew', ['Director', 'Camera operator', 'Sound recordist', 'Producer on call']),
        bullets('Kit', ['Cinema camera, two lenses', 'Lavalier and boom audio', 'LED lighting kit', 'Backup recording']),
      ]),

      br('band'),
      h('Deliverables', 1),
      table(
        ['Item', 'Length', 'Format'],
        [
          ['Hero film', '60–90 s', '16:9, 1:1, 9:16'],
          ['Cutdowns', '30 s, 15 s', '9:16'],
          ['Interview clips', '3 × 20 s', '9:16'],
          ['Stills', '20 edited frames', 'JPEG and RAW'],
        ],
        { caption: 'Two rounds of notes per deliverable. Additional revisions are billed hourly.' },
      ),

      br('band'),
      h('Investment', 1),
      table(
        ['Item', 'Fee'],
        [
          ['Pre-production and treatment', '$1,200'],
          ['Shoot day (crew and kit)', '$3,400'],
          ['Edit and colour', '$2,200'],
          ['Sound design and music licence', '$600'],
        ],
        { totalRow: true, caption: 'USD, excluding tax, travel outside the city and talent fees.' },
      ),
      h('Usage', 2),
      p('Perpetual, worldwide use on owned channels is included. Paid media use is included for twelve months; beyond that, or for broadcast, a licence extension applies.'),
      terms('50% on signature, 50% on delivery. Footage is archived for twelve months, then deleted unless storage is purchased.'),
      sign(),
    ],
    { preset: 'noir', accent: '#8A6A2F', pageNumbers: false, footerLabel: today() },
  );
}

function migrationTemplate(options: { title: string; client?: string }): Doc {
  const client = options.client || 'Your client';
  return base(
    [
      cover({
        title: options.title || 'Platform migration',
        subtitle: `Moving ${client} without losing traffic\nAudit, rebuild and cutover`,
        kicker: 'Proposal',
        meta: ['Prepared by', today(), 'Cutover: one window'],
      }),

      br('light'),
      h('Why this is careful work', 1),
      p('The site works. It is also slow, hard to edit and expensive to host. A migration is only successful if search rankings, links and conversion survive the move — and if there is a way back.'),
      cols([
        { title: 'What moves', body: 'Pages, posts, products, media, forms, redirects, analytics and the domain.' },
        { title: 'What stays', body: 'Third-party services, email, and any integration we agree to keep as-is.' },
      ]),
      note('Non-negotiable', 'A full crawl and redirect map exist before anything is switched. No exceptions, no “we will add redirects after”.'),

      br('light'),
      h('Plan', 1),
      table(
        ['Phase', 'Work', 'Output'],
        [
          ['Inventory', 'Full crawl, content and URL audit', 'Spreadsheet of every URL'],
          ['Rebuild', 'Templates, content migration, CMS setup', 'Staging site'],
          ['Redirects', '301 map, canonical review, sitemap', 'Verified redirect rules'],
          ['Cutover', 'DNS, SSL, deploy, smoke test', 'Live site'],
          ['Watch', 'Two weeks of monitoring and fixes', 'Weekly report'],
        ],
      ),
      h('Redirect policy', 2),
      ul([
        'Every indexed URL gets a single 301 to its closest match',
        'Deleted content redirects to its parent category',
        'Query strings preserved where analytics depends on them',
        'Internal links rewritten, never left to redirect',
      ]),

      br('band'),
      h('Cutover window', 1),
      p('A low-traffic window, announced a week ahead, with a maintenance page that returns 503 rather than 200 so search engines do not index it.'),
      cols([
        { title: 'Before', body: 'Full backup, staging freeze, DNS TTL lowered to five minutes, smoke test script ready.' },
        { title: 'During', body: 'Deploy, switch DNS, verify forms, checkout, analytics and redirects.' },
        { title: 'After', body: 'Watch error rates and rankings daily for two weeks; fix anything that appears within one working day.' },
      ]),
      h('Rollback', 2),
      p('The old site stays live and unchanged for thirty days. If anything critical fails, DNS is switched back within the window and the problem is investigated offline.'),

      br('dark'),
      h('Investment', 1),
      table(
        ['Phase', 'Investment'],
        [
          ['Audit and inventory', '$2,600'],
          ['Rebuild and migration', '$9,400'],
          ['Cutover and monitoring', '$3,200'],
        ],
        { totalRow: true, caption: 'USD, excluding tax and new hosting or platform subscriptions.' },
      ),
      terms('Fixed fee for the scope above. Content beyond the inventory, new templates and integrations discovered mid-project are quoted before work starts.'),
      sign(),
    ],
  );
}

function careTemplate(options: { title: string; client?: string }): Doc {
  const client = options.client || 'Your client';
  return base(
    [
      cover({
        title: options.title || 'Care & maintenance',
        subtitle: `Keeping ${client} online\nUpdates, monitoring and support`,
        kicker: 'Agreement',
        meta: ['Prepared by', today(), 'Monthly, 30 days notice'],
      }),

      br('light'),
      h('What the plan covers', 1),
      p('The site keeps working, stays patched, and someone answers when it does not. Support is a named person, not a ticket queue.'),
      cols([
        bullets('Included every month', [
          'Core, theme and plugin updates on staging first',
          'Daily backups with a 30-day retention',
          'Uptime and SSL monitoring with alerts',
          'Security scans and malware removal',
          'Up to 2 hours of content edits',
          'Monthly one-page health report',
        ]),
        bullets('Response times', [
          'Site down: within 2 hours, working hours',
          'Broken feature: next working day',
          'Content edits: within 3 working days',
          'Non-urgent requests: batched monthly',
        ]),
      ]),

      br('light'),
      h('Plans', 1),
      table(
        ['Plan', 'Hours', 'Response', 'Monthly'],
        [
          ['Care', '2 h edits', 'Next working day', '$450'],
          ['Care+', '5 h edits, staging site', '4 hours', '$850'],
          ['Managed', '10 h, priority queue', '2 hours', '$1,450'],
        ],
        { caption: 'Unused hours do not roll over. Work beyond the pool is billed at the agreed hourly rate.' },
      ),
      h('What is not included', 2),
      ul([
        'New features, redesigns or new pages beyond the hours pool',
        'Hosting, domain and third-party licence fees',
        'Content writing or photography',
        'Emergency out-of-hours work, quoted when it happens',
      ]),

      br('band'),
      h('How work is handled', 1),
      cols([
        { title: 'Report', body: 'Send the request with a screenshot and the URL. Anything urgent is called in as well.' },
        { title: 'Confirm', body: 'We reply with what it takes and whether it fits the hours pool. No surprise invoices.' },
        { title: 'Fix', body: 'Changes go to staging first where the plan includes it, then live, then a short note on what changed.' },
      ]),
      h('Reporting', 2),
      p('One page a month: updates applied, backups verified, uptime, hours used, and anything worth watching next month.'),

      br('dark'),
      h('Getting started', 1),
      p('Sign below and we take over the accounts, run a first full backup and audit, and schedule a short handover call. Existing issues found in the first two weeks are quoted at the hourly rate, not fixed silently.'),
      terms('Monthly in advance, cancel with 30 days notice. Response times apply during working hours, Monday to Friday, excluding public holidays.'),
      sign(),
    ],
  );
}

function discoveryTemplate(options: { title: string; client?: string }): Doc {
  const client = options.client || 'Your client';
  return base(
    [
      cover({
        title: options.title || 'Discovery sprint',
        subtitle: `Two weeks to a decision for ${client}\nResearch, prototype, recommendation`,
        kicker: 'Proposal',
        meta: ['Prepared by', today(), 'Fixed price, fixed dates'],
      }),

      br('light'),
      h('The point of a sprint', 1),
      p('You are about to spend a substantial amount on something nobody has described precisely. Two weeks of focused research and prototyping answers the expensive questions before the budget is committed.'),
      h('Questions this sprint answers', 2),
      ul([
        'Who is the primary user, and what do they do today instead?',
        'Which of the proposed features is actually load-bearing?',
        'What does the smallest useful version look like?',
        'What will this cost and take, with what confidence?',
      ]),
      note('The output is a decision', 'Not a strategy deck. A recommended scope, a rough plan and a price, or a clear recommendation not to build.'),

      br('light'),
      h('The two weeks', 1),
      table(
        ['Days', 'Work', 'Output'],
        [
          ['1–2', 'Kickoff, interviews, access to systems', 'Interview notes, assumptions list'],
          ['3–5', 'Audit, competitor review, analytics', 'Findings ranked by risk'],
          ['6–8', 'Prototype the core flow', 'Clickable prototype'],
          ['9', 'Testing with five users', 'Recording and notes'],
          ['10', 'Synthesis and recommendation', 'Written recommendation and estimate'],
        ],
      ),
      h('Who we need', 2),
      cols([
        { title: 'From you', body: 'One decision-maker, three to five users or customers, access to analytics and any existing research, two hours of interview time each.' },
        { title: 'From us', body: 'A lead researcher, a designer, and an engineer for feasibility questions. One person owns the outcome.' },
      ]),

      br('band'),
      h('What you get at the end', 1),
      ul([
        'A written recommendation: what to build first and what to leave out',
        'A clickable prototype of the core flow, usable in demos',
        'A prioritised list of risks with mitigations',
        'A rough estimate with confidence ranges, not a single number',
        'A short presentation to your stakeholders',
      ]),
      h('What happens next', 2),
      p('If you continue with the build, the sprint fee is credited against the first phase. If you do not, you keep everything produced and there is no obligation.'),

      br('dark'),
      h('Investment', 1),
      table(
        ['Item', 'Detail', 'Fee'],
        [
          ['Discovery sprint', 'Two weeks, fixed dates', '$6,800'],
          ['Extra user testing', 'Per additional five users', '$900'],
          ['Build credit', 'If the project continues', '−$6,800'],
        ],
        { caption: 'USD, excluding tax and travel outside the city.' },
      ),
      terms('50% to hold the dates, 50% on delivery of the recommendation. Dates are held for seven days from this proposal.'),
      sign(),
    ],
  );
}

function sowTemplate(options: { title: string; client?: string }): Doc {
  const client = options.client || 'Your client';
  return base(
    [
      cover({
        title: options.title || 'Statement of work',
        subtitle: `Design & build agreement\n${client}`,
        kicker: 'Statement of work',
        meta: ['Prepared by', today(), 'Reference SOW-001'],
        withDate: true,
      }),

      br('light'),
      h('Parties & purpose', 1),
      cols([
        { title: 'Studio', body: 'Your studio name\nStudio address line\nhello@yourstudio.com' },
        { title: 'Client', body: `${client}\nClient address line\naccounts@client.com` },
      ]),
      h('Purpose', 2),
      p(`This statement of work sets out exactly what is delivered, when, and what it costs, for ${client}. It sits under the master agreement both parties have signed and replaces any earlier verbal scope.`),
      h('Deliverables', 2),
      table(
        ['#', 'Deliverable', 'Acceptance'],
        [
          ['1', 'Discovery notes and a written point of view', 'Sign-off by email'],
          ['2', 'Design system and page templates', 'Approved in the review link'],
          ['3', 'Build, QA and handover session', 'Handover call plus source files'],
        ],
      ),

      br('light'),
      h('Schedule', 1),
      table(
        ['Week', 'Milestone', 'Depends on'],
        [
          ['1', 'Kickoff, access, discovery', 'Client attends kickoff'],
          ['2–3', 'Design direction and first pages', 'Feedback within two working days'],
          ['4–6', 'Build, content, QA', 'Final copy and images'],
          ['7', 'Handover and support window', 'Acceptance of deliverable 3'],
        ],
      ),
      h('Commercial terms', 2),
      table(
        ['Item', 'Amount'],
        [
          ['Fixed fee', '$18,000'],
          ['Payment', '40% signature · 40% design sign-off · 20% handover'],
        ],
      ),
      h('Change control', 2),
      p('Anything not listed above is a change. Changes are quoted in writing before any work starts, and never move the agreed milestones without your written agreement.'),
      terms('Fees exclude tax and third-party licences. Payment beyond 14 days pauses delivery until settled. Either party may terminate with 14 days written notice; work completed to that date is payable.'),
      sign(),
    ],
  );
}

function estimateTemplate(options: { title: string; client?: string }): Doc {
  const client = options.client || 'Your client';
  return base(
    [
      cover({
        title: options.title || 'Website estimate',
        subtitle: `Budget estimate\nPrepared for ${client}`,
        kicker: 'Estimate',
        meta: ['Prepared by', today(), 'Valid for 21 days'],
        withDate: true,
      }),

      br('light'),
      h('Estimate', 1),
      p('A line-by-line estimate for the work discussed. Figures are fixed for 21 days and become a fixed fee once the scope is signed.'),
      table(
        ['Item', 'Qty', 'Rate', 'Total'],
        [
          ['Discovery workshop & audit', '1', '$1,800', '$1,800'],
          ['Page design (unique layouts)', '5', '$1,200', '$6,000'],
          ['Build & responsive implementation', '1', '$6,500', '$6,500'],
          ['Content migration', '20 pages', '$40', '$800'],
          ['QA, launch & handover', '1', '$1,400', '$1,400'],
        ],
        { totalRow: true, caption: 'All figures in USD, excluding tax.' },
      ),
      cols([
        { title: 'Included', body: 'Design, build, responsive QA, launch, one training session and 30 days of fixes.' },
        { title: 'Not included', body: 'Copywriting, photography, stock licences, paid plugins and ongoing maintenance.' },
      ]),
      terms('Estimate valid for 21 days from the date above. Rates are held for the duration of the project. Scope changes are quoted before work starts.'),
      sign(),
    ],
  );
}

/* --------------------------------------------------------------- builder */

const BUILDERS: Record<TemplateId, (options: { title: string; client?: string }) => Doc> = {
  blank: (options) =>
    base([
      cover({
        title: options.title || 'Untitled proposal',
        subtitle: `Prepared for ${options.client || 'Your client'}`,
        meta: ['Prepared by', today(), 'Valid for 30 days'],
      }),
    ]),
  saqrih: saqrihTemplate,
  service: serviceTemplate,
  retainer: retainerTemplate,
  website: websiteTemplate,
  ecommerce: ecommerceTemplate,
  app: appTemplate,
  branding: brandingTemplate,
  seo: seoTemplate,
  social: socialTemplate,
  launch: launchTemplate,
  video: videoTemplate,
  migration: migrationTemplate,
  care: careTemplate,
  discovery: discoveryTemplate,
  sow: sowTemplate,
  estimate: estimateTemplate,
};

export function buildTemplate(id: TemplateId, options: { title: string; client?: string }): Doc {
  const build = BUILDERS[id] ?? BUILDERS.blank;
  const doc = build(options);

  doc.theme = { ...doc.theme, ...TEMPLATE_THEMES[id] };

  const first = doc.blocks[0];
  if (first?.type === 'cover' && !first.logo) {
    doc.blocks[0] = { ...first, logo: CATEGORY_MARK[templateById(id).category] };
  }

  return doc;
}

export function templateById(id: TemplateId): TemplateDefinition {
  return TEMPLATES.find((template) => template.id === id) ?? TEMPLATES[0];
}
