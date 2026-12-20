import { PRODUCTS } from '../../data/catalog.js';

/** Produits proposés à la vente (identifiants au format JSON, pour json_each) */
const PRODUCT_IDS = JSON.stringify(PRODUCTS.map((p) => p.id));

/** Catalogue : exercices, produits, formules et coachs */
export function catalogRepository({ all, get, run }) {
  return {
    async listExercises() {
      return all(
        'SELECT id, name, muscle, difficulty, equipment, image, image_female FROM exercises ORDER BY position',
      ).map(({ image_female, ...e }) => ({ ...e, imageFemale: image_female }));
    },

    async listProducts() {
      return all(
        `SELECT id, name, category, price, rating, reviews, size, badge, featured, image FROM products
                  WHERE id IN (SELECT value FROM json_each(?)) ORDER BY position`,
        PRODUCT_IDS,
      ).map((p) => ({ ...p, featured: !!p.featured }));
    },

    async listPlans() {
      return all('SELECT * FROM plans ORDER BY position').map((p) => ({
        id: p.id,
        name: p.name,
        tagline: p.tagline,
        monthlyPrice: p.monthly_price,
        icon: p.icon,
        popular: !!p.popular,
        features: JSON.parse(p.features),
      }));
    },

    async listCoaches() {
      return all('SELECT id, name, specialty, photo, bio FROM coaches ORDER BY position');
    },

    async getCoach(id) {
      return get('SELECT id, name, specialty, photo, bio FROM coaches WHERE id = ?', id) ?? null;
    },

    /** Fiche modifiée par le coach lui-même (elle n'est plus écrasée par le catalogue) */
    async updateCoach(id, { specialty, bio, photo }) {
      run(
        'UPDATE coaches SET specialty = ?, bio = ?, photo = ?, edited = 1 WHERE id = ?',
        specialty,
        bio,
        photo,
        id,
      );
      return this.getCoach(id);
    },
  };
}
