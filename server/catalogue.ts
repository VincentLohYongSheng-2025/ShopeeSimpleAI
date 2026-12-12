import type { Category, Kind, Product } from '../src/domain.ts';

type Listing = [id: string, name: string, price: number, example: string, benefit: string, tradeoff: string, tags?: string[]];
type Group = { category: Category; seller: string; variants: string[]; key: string; listings: Listing[] };
const groups: Record<Kind, Group> = {
  headphones: { category: 'electronics', seller: 'Soundcraft MY', variants: ['Charcoal', 'Cloud grey'], key: 'Battery life', listings: [
    ['studysound-h20', 'StudySound H20 Wireless Headphones', 89, '40 hours', 'Soft ear cushions and long battery life for study sessions.', 'No active noise cancellation.', ['wireless', 'over-ear', 'studying', 'laptop compatible']],
    ['studysound-lite', 'StudySound Lite Headphones', 59, '20 hours', 'Lightweight fit and a lower price for everyday study.', 'Shorter battery life than the H20.', ['wireless', 'over-ear', 'studying', 'laptop compatible']],
    ['quietstudy-pro', 'QuietStudy Pro Headphones', 99, '30 hours', 'Active noise cancellation for busy study spaces.', 'Heavier than the other headphones.', ['wireless', 'over-ear', 'studying', 'noise cancelling', 'laptop compatible']],
    ['quietstudy-max', 'QuietStudy Max Headphones', 139, '55 hours', 'Long battery life with active noise cancellation.', 'Bulkier travel case.', ['wireless', 'over-ear', 'studying', 'noise cancelling']],
    ['cordline-h10', 'Cordline H10 Wired Headphones', 39, 'Not applicable', 'Plugs directly into a 3.5 mm headphone jack.', 'Requires a cable.', ['wired', 'over-ear', 'studying']],
    ['studio-air', 'Studio Air Wireless Headphones', 109, '', 'Folding headband packs easily into a bag.', 'Battery life is unavailable.', ['wireless', 'over-ear', 'travel']],
  ] },
  shoes: { category: 'fashion', seller: 'Goodstep Studio', variants: ['EU 38', 'EU 40', 'EU 42', 'EU 44'], key: 'Upper material', listings: [
    ['stride-everyday', 'Stride Everyday Running Shoes', 79, 'Breathable mesh', 'A cushioned sole for short runs and daily walks.', 'Limited water resistance.', ['running', 'breathable']],
    ['stride-lite', 'Stride Lite Running Shoes', 69, 'Engineered mesh', 'A flexible sole for easy pavement runs.', 'Less cushioning for longer distances.', ['running', 'lightweight', 'breathable']],
    ['court-day', 'Court Day Sneakers', 75, 'Canvas', 'A simple design for everyday wear.', 'Flat sole with minimal arch support.', ['casual', 'walking']],
    ['trail-step', 'Trail Step Running Shoes', 119, 'Ripstop mesh', 'A grippy outsole for light trails.', 'Firmer feel on pavement.', ['running', 'hiking']],
  ] },
  lamp: { category: 'home', seller: 'Softlight Living', variants: ['Sage', 'Warm white'], key: 'Brightness', listings: [
    ['forma-desk-lamp', 'Forma LED Desk Lamp', 65, '3 levels', 'An adjustable arm directs light over your desk.', 'Requires a nearby wall socket.', ['studying', 'adjustable', 'dimmable']],
    ['glow-mini', 'Glow Mini Bedside Lamp', 49, '1 level', 'Warm light for small bedside tables.', 'Brightness is fixed.', ['bedroom']],
    ['line-task', 'Line Task Desk Lamp', 99, '5 levels', 'Choose a brightness for detailed tasks or ambient light.', 'Needs more desk space.', ['studying', 'adjustable', 'dimmable']],
  ] },
  bag: { category: 'fashion', seller: 'Carry Lab', variants: ['Sand', 'Charcoal'], key: 'Capacity', listings: [
    ['daypack-canvas', 'Everyday Canvas Daypack', 59, '16 L', 'Room for books and daily essentials.', 'Canvas is less suitable for heavy rain.', ['studying', 'travel']],
    ['metro-pack', 'Metro Laptop Backpack', 119, '22 L', 'Padded laptop sleeve and a roomy front pocket.', 'Larger footprint for light days.', ['studying', 'laptop compatible', 'travel']],
    ['field-pack', 'Field Mini Backpack', 49, '10 L', 'A compact bag for short trips.', 'Too small for most laptops.', ['travel', 'lightweight']],
    ['weekend-pack', 'Weekend Carry Backpack', 89, '20 L', 'Wide opening makes packing easier.', 'No padded laptop sleeve.', ['travel']],
  ] },
  laptop: { category: 'electronics', seller: 'Bytehouse MY', variants: ['Silver', 'Graphite'], key: 'Memory', listings: [
    ['campusbook-14', 'CampusBook 14 Laptop', 1999, '8 GB', 'A compact laptop for notes, browsing and video calls.', 'Limited memory for heavier editing.', ['studying', 'lightweight']],
    ['campusbook-plus', 'CampusBook Plus 15 Laptop', 2399, '16 GB', 'Extra memory for running several apps at once.', 'Larger and heavier than the 14-inch model.', ['studying', '16 gb']],
    ['notebook-go', 'Notebook Go 13 Laptop', 1599, '8 GB', 'A small screen and light chassis for carrying around campus.', 'Less screen space for side-by-side work.', ['studying', 'lightweight']],
    ['renderbook-pro', 'RenderBook Pro 16 Laptop', 3299, '32 GB', 'More memory for demanding coursework.', 'Above many student budgets.', ['studying', '32 gb']],
  ] },
  earbuds: { category: 'electronics', seller: 'Soundcraft MY', variants: ['White', 'Graphite'], key: 'Battery life', listings: [
    ['pocketbuds', 'PocketBuds True Wireless Earbuds', 79, '24 hours with case', 'Small case slips easily into a pocket.', 'No active noise cancellation.', ['wireless', 'in-ear', 'studying']],
    ['pocketbuds-plus', 'PocketBuds Plus Earbuds', 109, '32 hours with case', 'Longer battery life for commutes.', 'Case is slightly larger.', ['wireless', 'in-ear', 'travel']],
    ['focusbuds', 'FocusBuds Earbuds', 129, '28 hours with case', 'Active noise cancellation for busier spaces.', 'Silicone tips may take time to fit.', ['wireless', 'in-ear', 'noise cancelling', 'studying']],
  ] },
  chair: { category: 'home', seller: 'Forma Home', variants: ['Black', 'Grey'], key: 'Lumbar support', listings: [
    ['align-mesh', 'Align Mesh Office Chair', 229, 'Fixed', 'A breathable back and adjustable seat height.', 'Lumbar support is fixed.', ['office', 'comfortable', 'adjustable']],
    ['align-pro', 'Align Pro Office Chair', 379, 'Adjustable', 'Adjustable lumbar support for longer desk sessions.', 'Requires assembly and more floor space.', ['office', 'comfortable', 'adjustable', 'adjustable lumbar']],
    ['align-compact', 'Align Compact Desk Chair', 159, '', 'A compact frame for smaller desks.', 'Lumbar support details are unavailable.', ['office', 'compact']],
    ['align-air', 'Align Air Office Chair', 289, 'Fixed', 'Mesh seat and back let air circulate.', 'Armrests are fixed.', ['office', 'comfortable']],
  ] },
  bottle: { category: 'home', seller: 'Forma Home', variants: ['Lilac', 'Stone'], key: 'Capacity', listings: [
    ['sip-bottle', 'Sip Steel Water Bottle', 45, '500 mL', 'A compact bottle for a day bag.', 'Smaller capacity for longer trips.', ['travel', 'compact']],
    ['sip-flask', 'Sip Insulated Flask', 65, '750 mL', 'Insulated walls help drinks stay cool.', 'Wider than many cupholders.', ['travel', 'insulated']],
    ['sip-jug', 'Sip Day Jug', 79, '1 L', 'More water between refills.', 'Heavier to carry when full.', ['insulated']],
  ] },
  mug: { category: 'home', seller: 'Softlight Living', variants: ['Oat', 'Stone'], key: 'Capacity', listings: [
    ['morning-mug', 'Morning Ceramic Mug', 24, '320 mL', 'A wide handle is easy to grip.', 'Ceramic can chip if dropped.', ['kitchen']],
    ['slow-mug', 'Slow Coffee Mug', 29, '280 mL', 'A compact size for smaller coffees.', 'Less room for milk.', ['kitchen', 'compact']],
    ['studio-mug', 'Studio Breakfast Mug', 37, '420 mL', 'A larger mug for breakfast tea.', 'Takes more shelf space.', ['kitchen']],
  ] },
  speaker: { category: 'electronics', seller: 'Soundcraft MY', variants: ['Cream', 'Black'], key: 'Battery life', listings: [
    ['roomtone-mini', 'RoomTone Mini Speaker', 69, '8 hours', 'Small enough for a bedside table.', 'Limited bass output.', ['wireless', 'compact']],
    ['roomtone-go', 'RoomTone Go Speaker', 119, '12 hours', 'Fits a small bag for weekends away.', 'Does not include a carry pouch.', ['wireless', 'travel']],
    ['roomtone-plus', 'RoomTone Plus Speaker', 169, '16 hours', 'Longer battery life for shared rooms.', 'Heavier to carry.', ['wireless']],
  ] },
  shirt: { category: 'fashion', seller: 'Everyday Thread', variants: ['S', 'M', 'L', 'XL'], key: 'Material', listings: [
    ['daily-tee', 'Daily Cotton T-Shirt', 39, '100% cotton', 'Soft fabric for everyday wear.', 'May shrink in hot washes.', ['casual', 'cotton']],
    ['heavy-tee', 'Heavyweight Cotton T-Shirt', 55, '100% cotton', 'Thicker fabric keeps its shape.', 'Feels warmer outdoors.', ['casual', 'cotton']],
    ['move-tee', 'Move Active T-Shirt', 49, 'Polyester blend', 'Light fabric for active days.', 'A slimmer fit through the shoulders.', ['running', 'lightweight']],
  ] },
  basket: { category: 'home', seller: 'Forma Home', variants: ['Natural', 'Sand'], key: 'Capacity', listings: [
    ['woven-basket', 'Woven Storage Basket', 39, '12 L', 'Keeps small items together on a shelf.', 'Soft sides are less rigid.', ['storage']],
    ['woven-large', 'Woven Laundry Basket', 79, '35 L', 'Carry handles make it easier to move laundry.', 'Takes more floor space.', ['storage']],
    ['shelf-bin', 'Woven Shelf Organiser', 29, '7 L', 'A small footprint for narrow shelving.', 'Limited room for bulky items.', ['storage', 'compact']],
  ] },
};

export const catalogue: Product[] = Object.entries(groups).flatMap(([key, group]) =>
  group.listings.map(([id, name, rm, value, benefit, tradeoff, tags = []], index) => {
    const kind = key as Kind;
    const specs: Record<string, string> = value ? { [group.key]: value } : {};
    if (kind === 'headphones') {
      specs.Connection = tags.includes('wireless') ? 'Bluetooth' : '3.5 mm cable';
      if (id !== 'studio-air') specs['Noise cancellation'] = tags.includes('noise cancelling') ? 'Active' : 'Unavailable on this model';
      if (tags.includes('laptop compatible')) specs['Laptop compatibility'] = 'Bluetooth-enabled laptops';
    }
    const skus = group.variants.map((variant, variantIndex) => ({
      id: id + '-' + (variantIndex + 1), name: variant,
      price: rm * 100 + (variantIndex === 1 && (kind === 'headphones' || kind === 'lamp') ? 500 : 0),
      stock: (index + variantIndex) % 4 === 3 ? 0 : 5 + (index * 3 + variantIndex) % 14,
    }));
    const rating = 4.8 - (index % 4) * 0.2;
    return {
      id, name, category: group.category, kind, seller: group.seller,
      image: '/products/' + (kind === 'headphones' && id !== 'studysound-h20' ? id : kind) + '.jpg', specs, tags,
      benefit, tradeoff, rating: Number(rating.toFixed(1)),
      reviews: [
        { author: 'Aina', rating: index % 3 === 0 ? 5 : 4, text: benefit, date: '2026-11-22' },
        { author: 'Daniel', rating: 4, text: tradeoff, date: '2026-12-02' },
      ],
      skus: id === 'studysound-h20' ? [{ id: 'h20-cable', name: 'Replacement cable', price: 290, stock: 20, accessory: true, image: '/products/h20-cable.jpg' }, ...skus] : skus,
    };
  }),
);
export const featuredIds = ['studysound-h20', 'stride-everyday', 'forma-desk-lamp', 'daypack-canvas'];
