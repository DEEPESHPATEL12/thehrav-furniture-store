// Prices are in rupees and include GST. GST rates and HSN codes are demo values: check them before real use.
const wood = { hsn_code: '9403', gst_rate: 18 };
const seat = { hsn_code: '9401', gst_rate: 18 };
const cane = { hsn_code: '9401', gst_rate: 5 };
const lamp = { hsn_code: '9405', gst_rate: 18 };
const soft = { hsn_code: '9404', gst_rate: 18 };
const image = (slug) => `/images/products/${slug}.webp`;

export const products = [
  { slug: 'baithak-sofa', name: 'Baithak Sofa', room: 'living', ...seat, price: 74990, mrp: 89990, stock: 6, featured: true,
    description: 'A deep, square three-seater in charcoal weave. Low arms, wide seats and loose back cushions.', material: 'Hardwood frame, woven fabric', dimensions: '228 × 96 × 72 cm' },
  { slug: 'sukoon-lounge-chair', name: 'Sukoon Lounge Chair', room: 'living', ...seat, price: 28990, mrp: 34990, stock: 12, featured: true,
    description: 'Slung leather on a slim metal frame. It sits low and softens with use.', material: 'Leather, powder-coated steel', dimensions: '70 × 76 × 78 cm' },
  { slug: 'lakkad-coffee-table', name: 'Lakkad Coffee Table', room: 'living', ...wood, price: 32990, mrp: 38990, stock: 5, featured: false,
    description: 'One solid block of a table with the grain left to show. Heavy enough to stay where you put it.', material: 'Reclaimed-look solid wood', dimensions: '130 × 70 × 36 cm' },
  { slug: 'dopahar-arc-lamp', name: 'Dopahar Arc Lamp', room: 'living', ...lamp, price: 14990, mrp: 17990, stock: 9, featured: false,
    description: 'A brass-finish arc that reaches over the sofa, so the light lands on your page.', material: 'Brass-finish steel', dimensions: '110 × 35 × 195 cm' },
  { slug: 'mudda-leather-pouf', name: 'Mudda Leather Pouf', room: 'living', ...seat, price: 7990, mrp: 9490, stock: 16, featured: false,
    description: 'A footrest, a spare seat, or a place for the tray. Hand-stitched seams.', material: 'Tan leather, foam core', dimensions: '45 × 45 × 42 cm' },
  { slug: 'mehfil-leather-sofa', name: 'Mehfil Leather Sofa', room: 'living', ...seat, price: 109990, mrp: 129990, stock: 3, featured: false,
    description: 'A classic three-seater in tan leather on tapered wooden legs.', material: 'Leather, solid wood legs', dimensions: '212 × 90 × 82 cm' },
  { slug: 'dhol-nesting-tables', name: 'Dhol Nesting Tables', room: 'living', ...wood, price: 18490, mrp: 21990, stock: 8, featured: false,
    description: 'A pair of round drum tables, one tall and one low. Sold as a set of two.', material: 'Solid wood', dimensions: '60 and 45 cm across' },
  { slug: 'dhyan-swivel-chair', name: 'Dhyan Swivel Chair', room: 'living', ...seat, price: 19990, mrp: 23990, stock: 10, featured: false,
    description: 'An upholstered shell that turns on a wooden star base. Good beside a window or a desk.', material: 'Wool-blend fabric, wood base', dimensions: '66 × 68 × 80 cm' },
  { slug: 'rasoi-dining-table', name: 'Rasoi Dining Table', room: 'kitchen', ...wood, price: 62990, mrp: 74990, stock: 4, featured: true,
    description: 'A long timber table on splayed legs, with room for eight and all the serving dishes.', material: 'Solid wood, oil finish', dimensions: '240 × 95 × 75 cm' },
  { slug: 'saathi-dining-chair', name: 'Saathi Dining Chair', room: 'kitchen', ...cane, price: 11490, mrp: 13490, stock: 32, featured: false,
    description: 'A curved oak back and a hand-woven cord seat. Sold singly.', material: 'Oak, woven paper cord', dimensions: '55 × 51 × 76 cm' },
  { slug: 'deepak-pendant-lamp', name: 'Deepak Pendant Lamp', room: 'kitchen', ...lamp, price: 4990, mrp: 5990, stock: 24, featured: false,
    description: 'A small tapered shade that drops soft light over the table. Takes an E27 bulb.', material: 'Concrete-finish shade', dimensions: '18 × 18 × 24 cm' },
  { slug: 'chai-stool', name: 'Chai Stool', room: 'kitchen', ...seat, price: 6490, mrp: 7990, stock: 18, featured: false,
    description: 'A plain, sturdy wooden stool for the counter, the balcony or the top shelf.', material: 'Limewashed solid wood', dimensions: '38 × 38 × 65 cm' },
  { slug: 'neend-platform-bed', name: 'Neend Platform Bed', room: 'bedroom', ...wood, price: 84990, mrp: 99990, stock: 5, featured: true,
    description: 'A low bed built on thick timber blocks. Mattress and bedding not included.', material: 'Solid wood', dimensions: '200 × 220 × 38 cm' },
  { slug: 'sirhana-bedside-table', name: 'Sirhana Bedside Table', room: 'bedroom', ...wood, price: 9490, mrp: 11490, stock: 20, featured: false,
    description: 'An open shelf with rounded corners, sized for a few books and a glass of water.', material: 'Solid wood', dimensions: '48 × 36 × 55 cm' },
  { slug: 'almari-wardrobe', name: 'Almari Wardrobe', room: 'bedroom', ...wood, price: 58990, mrp: 68990, stock: 3, featured: false,
    description: 'Two doors, a deep drawer below and warm, even grain throughout.', material: 'Wood and veneer', dimensions: '105 × 58 × 195 cm' },
  { slug: 'takiya-cushion', name: 'Takiya Floor Cushion', room: 'bedroom', ...soft, price: 2490, mrp: 2990, stock: 40, featured: false,
    description: 'A generous square cushion in washed linen. The cover zips off for washing.', material: 'Linen cover, fibre fill', dimensions: '65 × 65 cm' },
  { slug: 'baramda-cane-chair', name: 'Baramda Cane Chair', room: 'terrace', ...cane, price: 24990, mrp: 29990, stock: 7, featured: true,
    description: 'A high-backed cane chair that wraps around you. Keep it under cover when it rains.', material: 'Cane and rattan, cushion included', dimensions: '85 × 88 × 135 cm' },
  { slug: 'aangan-outdoor-sofa', name: 'Aangan Outdoor Sofa', room: 'terrace', ...seat, price: 68990, mrp: 79990, stock: 4, featured: true,
    description: 'Woven outdoor seating with thick cushions and covers that come off for washing.', material: 'All-weather weave, outdoor fabric', dimensions: '190 × 84 × 72 cm' },
  { slug: 'gol-ottoman', name: 'Gol Ottoman', room: 'terrace', ...seat, price: 12990, mrp: 15490, stock: 11, featured: false,
    description: 'A big round ottoman for feet, trays or two extra guests.', material: 'Outdoor fabric, foam core', dimensions: '95 × 95 × 38 cm' },
].map((p) => ({ ...p, image: image(p.slug) }));
