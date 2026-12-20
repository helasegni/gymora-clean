/** Exercices favoris des adhérents */
export function favoritesRepository({ all, run }) {
  return {
    async listFavorites(userId) {
      return all('SELECT exercise_id FROM favorites WHERE user_id = ?', userId).map(
        (r) => r.exercise_id,
      );
    },

    async addFavorite(userId, exerciseId) {
      run(
        'INSERT OR IGNORE INTO favorites (user_id, exercise_id) VALUES (?, ?)',
        userId,
        exerciseId,
      );
    },

    async removeFavorite(userId, exerciseId) {
      run('DELETE FROM favorites WHERE user_id = ? AND exercise_id = ?', userId, exerciseId);
    },
  };
}
