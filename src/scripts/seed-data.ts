// Sample products for a new store. The pictures are in the frontend repo under
// public/products, so they show up without a Cloudinary account.
type Sample = [
  file: string, name: string, unit: string, category: string,
  price: number, mrp: number, stock: number, description: string,
];

const samples: Sample[] = [
  ["wheat-atta", "Whole Wheat Atta", "5 kg", "pantry", 265, 310, 40, "Stone-ground whole wheat flour for soft rotis and parathas. Keep it in a dry, airtight box."],
  ["basmati-rice", "Aged Basmati Rice", "5 kg", "pantry", 649, 725, 25, "Long grains that stay separate after cooking. Soak for 30 minutes for the best biryani."],
  ["toor-dal", "Toor Dal", "1 kg", "pantry", 168, 168, 60, "Unpolished split pigeon peas for everyday dal and sambar."],
  ["sunflower-oil", "Sunflower Oil", "1 L", "pantry", 145, 165, 48, "Light refined oil for daily cooking and frying."],
  ["forest-honey", "Forest Honey", "500 g", "pantry", 299, 349, 18, "Raw honey with nothing added. It may turn cloudy in winter, which is normal; stand the jar in warm water to clear it."],
  ["iodised-salt", "Iodised Salt", "1 kg", "pantry", 28, 28, 120, "Fine, free-flowing iodised salt."],
  ["turmeric-powder", "Turmeric Powder", "200 g", "pantry", 62, 70, 55, "Ground haldi with a deep colour and an earthy smell."],
  ["masala-noodles", "Masala Noodles", "Pack of 4", "snacks", 56, 60, 90, "Instant noodles with a spice sachet. Ready in two minutes."],
  ["glucose-biscuits", "Glucose Biscuits", "800 g", "snacks", 85, 90, 75, "Crisp, milky biscuits made for dipping in chai."],
  ["potato-chips", "Salted Potato Chips", "150 g", "snacks", 50, 50, 64, "Thin potato slices with just salt."],
  ["roasted-makhana", "Roasted Makhana", "100 g", "snacks", 180, 220, 22, "Fox nuts roasted with a little ghee and rock salt."],
  ["mixed-nuts", "Mixed Nuts", "400 g", "snacks", 420, 499, 4, "Almonds, cashews, walnuts and raisins. Contains tree nuts."],
  ["dark-chocolate", "Dark Chocolate Bar", "100 g", "snacks", 120, 140, 38, "55% cocoa, smooth and not too sweet. Keep it away from heat."],
  ["assam-tea", "Assam Tea", "500 g", "drinks", 245, 275, 34, "Strong leaf tea that stands up to milk and sugar."],
  ["filter-coffee", "Filter Coffee Powder", "200 g", "drinks", 190, 210, 27, "South Indian blend with 20% chicory, ground for a metal filter."],
  ["mango-drink", "Mango Drink", "1 L", "drinks", 110, 125, 42, "Made with Alphonso and Totapuri pulp. Shake well and serve cold."],
  ["coconut-water", "Tender Coconut Water", "200 ml", "drinks", 60, 60, 0, "Nothing but coconut water, from Kerala."],
  ["rolled-oats", "Rolled Oats", "1 kg", "breakfast", 199, 240, 31, "Whole rolled oats for porridge, upma or overnight oats."],
  ["corn-flakes", "Corn Flakes", "875 g", "breakfast", 310, 345, 20, "Crunchy flakes for a quick breakfast with cold milk."],
  ["toned-milk", "Toned Milk", "1 L", "breakfast", 68, 68, 50, "Long-life toned milk. Refrigerate after opening and finish within two days."],
  ["peanut-butter", "Crunchy Peanut Butter", "1 kg", "breakfast", 349, 425, 3, "Roasted peanuts with no added sugar. Stir before use. Contains peanuts."],
  ["floor-cleaner", "Floral Floor Cleaner", "1 L", "home care", 189, 215, 36, "One capful in half a bucket of water. Safe on tile, marble and granite."],
  ["laundry-powder", "Laundry Powder", "2 kg", "home care", 320, 380, 28, "Works in a bucket or a machine and lifts everyday stains."],
  ["dishwash-liquid", "Lemon Dishwash Liquid", "750 ml", "home care", 165, 185, 44, "Cuts through grease with a few drops and is kind to hands."],
  ["incense-sticks", "Rose Incense Sticks", "Pack of 100", "home care", 75, 90, 58, "Hand-rolled agarbatti. Each stick burns for about 40 minutes."],
  ["sandal-soap", "Sandal Soap", "4 x 100 g", "personal care", 160, 192, 47, "Gentle bathing bars with a light sandalwood scent."],
  ["mint-toothpaste", "Mint Toothpaste", "200 g", "personal care", 110, 125, 66, "Fluoride toothpaste with a cool mint finish."],
  ["coconut-hair-oil", "Coconut Hair Oil", "300 ml", "personal care", 130, 145, 39, "Pure coconut oil. It sets solid below 24°C; warm the bottle in your hands."],
  ["hand-wash", "Moisturising Hand Wash", "750 ml", "personal care", 149, 199, 52, "Foaming hand wash with aloe, in a pump bottle."],
];

export const sampleProducts = samples.map(
  ([file, name, unit, category, price, mrp, stock, description]) => ({
    name,
    unit,
    category,
    price,
    mrp: mrp > price ? mrp : 0,
    stock,
    description,
    photo: `/products/${file}.svg`,
  })
);

export const sampleCoupon = { code: "WELCOME100", amount: 100, minOrder: 500, maxUses: 1000 };
