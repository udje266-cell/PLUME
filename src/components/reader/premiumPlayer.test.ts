import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchPremiumAudio, requestPremiumAudio } from './premiumPlayer';
import { resetFeaturesCache } from '../../utils/features';

describe('premiumPlayer sous cadenas', () => {
  afterEach(() => { resetFeaturesCache(); vi.unstubAllGlobals(); });

  it('sends no premium-audio request while server voices are locked', async () => {
    // Arrange : features par defaut (verrouillees)
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    // Act
    const info = await fetchPremiumAudio('c1', 'ryan');
    requestPremiumAudio('c1', 'ryan');

    // Assert
    expect(info).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
