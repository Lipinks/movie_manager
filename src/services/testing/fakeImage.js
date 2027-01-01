/**
 * Stands in for the browser's Image in tests, where nothing is downloaded. A
 * picture whose address has "bad" in it fails, one with "slow" in it never
 * answers, and every other one loads.
 *
 * `FakeImage.tried` lists the addresses in the order they were asked for, and
 * `FakeImage.most` is the most that were under way at once.
 */
class FakeImage {
  static tried = [];
  static open = 0;
  static most = 0;

  static reset() {
    FakeImage.tried = [];
    FakeImage.open = 0;
    FakeImage.most = 0;
  }

  set src(address) {
    if (this.isOpen) {
      this.isOpen = false;
      FakeImage.open -= 1;
    }
    if (!address) return;

    this.isOpen = true;
    FakeImage.tried.push(address);
    FakeImage.open += 1;
    FakeImage.most = Math.max(FakeImage.most, FakeImage.open);

    if (address.includes('slow')) return;
    setTimeout(() => (address.includes('bad') ? this.onerror : this.onload)?.(), 0);
  }
}

/** Use FakeImage for the length of a test file. */
export const installFakeImages = () => {
  const RealImage = window.Image;

  beforeEach(() => {
    FakeImage.reset();
    window.Image = FakeImage;
  });

  afterEach(() => {
    window.Image = RealImage;
  });
};

export default FakeImage;
