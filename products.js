var PRODUCTS = [
  {
    id: "nz-hamilton",
    stock: 9,      // number left; 0 = out of stock
    name: "Hamilton New Zealand Temple",
    price: 129,    // full price (from 26 Dec 2026)
    salePrice: 109, // Christmas special (ends automatically after SALE_ENDS)
    description: "3D-printed matte white temple on a marble base, with the tall spire, window columns and front steps of the Hamilton temple in fine detail.",
    category: "Temple model",
    material: "Matte white PLA, marble base",
    dims: { width: 140, length: 185, height: 195 }, // mm
    images: [
      { src: "img/hamilton-1.webp", alt: "Hamilton Temple model, front view" },
      { src: "img/hamilton-2.webp", alt: "Hamilton Temple model, three-quarter front view" },
      { src: "img/hamilton-3.webp", alt: "Hamilton Temple model, side view showing the window columns" }
    ]
  },
  {
    id: "auckland-nz",
    stock: 12,      // number left; 0 = out of stock
    name: "Auckland New Zealand Temple",
    price: 129,    // full price (from 26 Dec 2026)
    salePrice: 109, // Christmas special (ends automatically after SALE_ENDS)
    description: "3D-printed matte white temple on a marble base, with the stepped spire, tall arched front window and columned sides of the Auckland temple in fine detail.",
    category: "Temple model",
    material: "Matte white PLA, marble base",
    dims: { width: 140, length: 185, height: 205 }, // mm
    images: [
      { src: "img/auckland-1.webp", alt: "Auckland Temple model, front view" },
      { src: "img/auckland-2.webp", alt: "Auckland Temple model, three-quarter view showing the columned side" }
    ]
  },
  {
    id: "jesus-christ",
    stock: 0,      // number left; 0 = out of stock
    name: "The Christus in Beige",
    price: 90,     // full price
    salePrice: 75, // Christmas special (ends automatically after SALE_ENDS)
    description: "3D-printed Christus: the Saviour, Jesus Christ, with arms outstretched, in a faceted sculpted style. Beige figure on a brown base.",
    category: "Figure",
    material: "Beige figure, brown base",
    dims: { width: 140, length: 100, height: 240 }, // mm
    images: [
      { src: "img/christus-beige-1.webp", alt: "The Christus in beige, Jesus Christ with arms outstretched on a brown base, front view" },
      { src: "img/christus-beige-2.webp", alt: "The Christus in beige, three-quarter view on its brown base" }
    ]
  },
  {
    id: "jesus-christ-white",
    stock: 5,      // number left; 0 = out of stock
    name: "The Christus in White",
    price: 90,     // full price
    salePrice: 75, // Christmas special (ends automatically after SALE_ENDS)
    description: "3D-printed Christus: the Saviour, Jesus Christ, with arms outstretched, in a faceted sculpted style. Matte white figure on a marble base.",
    category: "Figure",
    material: "Matte white figure, marble base",
    dims: { width: 140, length: 100, height: 240 }, // mm
    images: [
      { src: "img/christus-white-1.webp", alt: "The Christus in white, Jesus Christ with arms outstretched on a marble base, front view" },
      { src: "img/christus-white-2.webp", alt: "The Christus in white, three-quarter view on its marble base" }
    ]
  },
  {
    id: "good-shepherd",
    stock: 10,     // number left; 0 = out of stock
    name: "The Good Shepherd",
    price: 90,     // full price
    description: "3D-printed Good Shepherd: the Saviour, Jesus Christ, holding a lamb in His arms with His shepherd's crook, in a faceted sculpted style. Matte white figure on a marble base.",
    category: "Figure",
    material: "Matte white figure, marble base",
    dims: { width: 110, length: 90, height: 220 }, // mm
    images: [
      { src: "img/shepherd-1.webp", alt: "The Good Shepherd, Jesus Christ holding a lamb and a shepherd's crook, on a marble base" }
    ]
  },
  {
    id: "nativity",
    stock: 0,      // number left; 0 = out of stock
    name: "The Nativity",
    price: 60,     // full price
    salePrice: 55, // Christmas special (ends automatically after SALE_ENDS)
    description: "3D-printed white nativity scene: Mary and Joseph with the baby Jesus in the manger, beneath an arch crowned by the star of Bethlehem, on a round base.",
    category: "Figure",
    material: "PLA, white",
    dims: { width: 143, length: 143, height: 145 }, // mm
    images: [
      { src: "img/nativity-1.webp", alt: "White nativity scene with Mary, Joseph and baby Jesus under an arch with a star, front view" },
      { src: "img/nativity-2.webp", alt: "Nativity scene close-up, showing Mary praying beside the manger and Joseph with his staff" }
    ]
  },
  {
    id: "auckland-key-tags",
    stock: 20,     // number of 5-packs left; 0 = out of stock
    name: "5 Pack Auckland Temple Key Tags",
    price: 30,     // full price
    description: "Five Auckland Temple key tags in a marble finish. Great to share with friends and family. Add one to each set of keys as a daily reminder to focus on the temple and an eternal perspective.",
    category: "Key tags",
    base: false,   // no display base
    shipRates: { north: 9.60, south: 9.60 }, // NZ Post XS Economy $5.60 + $3 packaging + $1 printing
    freeWithBox: true, // ships free in the same box when the order has a temple or figure
    material: "Marble",
    dims: { width: 43, length: 54, thickness: 4 }, // mm
    images: [
      { src: "img/keytags-1.webp", alt: "Five Auckland Temple key tags in a marble finish, fanned out" },
      { src: "img/keytags-2.webp", alt: "Auckland Temple key tag close-up, showing the temple in raised detail and the key ring hole" }
    ]
  }
];

// Approved customer reviews. Add one object per review, e.g.
// { name: "Mere S.", country: "New Zealand", product: "auckland-nz", rating: 5, comment: "…", date: "2026-12", photo: "img/reviews/mere-s.webp" }
// photo is optional; put approved customer photos in img/reviews/
var REVIEWS = [
];
