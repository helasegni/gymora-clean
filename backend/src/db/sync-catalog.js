import { COACHES, EXERCISES, PLANS, PRODUCTS } from '../data/catalog.js';

/** Synchronise le catalogue de référence (exercices, produits, formules, coachs) avec data/catalog.js */
export function syncCatalog({ run, tx, prepare }) {
  tx(() => {
    const ex =
      prepare(`INSERT INTO exercises (id, name, muscle, difficulty, equipment, image, image_female, position) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET name = excluded.name, muscle = excluded.muscle, difficulty = excluded.difficulty,
        equipment = excluded.equipment, image = excluded.image, image_female = excluded.image_female, position = excluded.position`);
    EXERCISES.forEach((e, i) =>
      ex.run(e.id, e.name, e.muscle, e.difficulty, e.equipment, e.image, e.imageFemale, i),
    );
    // Exercices retirés du catalogue (les favoris associés sont supprimés en cascade)
    run(
      `DELETE FROM exercises WHERE id NOT IN (SELECT value FROM json_each(?))`,
      JSON.stringify(EXERCISES.map((e) => e.id)),
    );

    const pr =
      prepare(`INSERT INTO products (id, name, category, price, rating, reviews, size, badge, featured, image, position) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET name = excluded.name, category = excluded.category, price = excluded.price, rating = excluded.rating,
        reviews = excluded.reviews, size = excluded.size, badge = excluded.badge, featured = excluded.featured, image = excluded.image, position = excluded.position`);
    PRODUCTS.forEach((p, i) =>
      pr.run(
        p.id,
        p.name,
        p.category,
        p.price,
        p.rating,
        p.reviews,
        p.size,
        p.badge,
        p.featured ? 1 : 0,
        p.image,
        i,
      ),
    );
    // Produits retirés du catalogue : supprimés, sauf s'ils figurent dans d'anciennes commandes (ils ne sont alors plus listés)
    run(
      `DELETE FROM products WHERE id NOT IN (SELECT value FROM json_each(?)) AND id NOT IN (SELECT product_id FROM order_items)`,
      JSON.stringify(PRODUCTS.map((p) => p.id)),
    );

    const pl =
      prepare(`INSERT INTO plans (id, name, tagline, monthly_price, icon, popular, features, position) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET name = excluded.name, tagline = excluded.tagline, monthly_price = excluded.monthly_price,
        icon = excluded.icon, popular = excluded.popular, features = excluded.features, position = excluded.position`);
    PLANS.forEach((p, i) =>
      pl.run(
        p.id,
        p.name,
        p.tagline,
        p.monthlyPrice,
        p.icon,
        p.popular ? 1 : 0,
        JSON.stringify(p.features),
        i,
      ),
    );

    const co =
      prepare(`INSERT INTO coaches (id, name, specialty, photo, bio, position) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET name = excluded.name, position = excluded.position,
        specialty = CASE WHEN coaches.edited THEN coaches.specialty ELSE excluded.specialty END,
        photo = CASE WHEN coaches.edited THEN coaches.photo ELSE excluded.photo END,
        bio = CASE WHEN coaches.edited THEN coaches.bio ELSE excluded.bio END`);
    COACHES.forEach((c, i) => co.run(c.id, c.name, c.specialty, c.photo, c.bio, i));
  });
}
