import { fitWithin, readPhoto } from './image';

describe('readPhoto', () => {
  it('shrinks large pictures and never enlarges small ones', () => {
    expect(fitWithin(4000, 3000, 512)).toEqual({ width: 512, height: 384 });
    expect(fitWithin(200, 100, 512)).toEqual({ width: 200, height: 100 });
  });

  it('rejects files that are not pictures', async () => {
    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    await expect(readPhoto(file)).rejects.toThrow('Choose a PNG, JPEG, WebP or GIF picture.');
  });
});
