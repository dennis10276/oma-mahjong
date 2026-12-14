'use strict';

const MAX_CLOCK = 25;

// Existing cards for clocks up to 19 certify costs only through that deadline.
// Keep their proof range when replaying them.
function priceHorizon(minimum, displayed) {
  return Math.min(minimum + 3, displayed <= 19 ? 19 : MAX_CLOCK);
}

module.exports = { MAX_CLOCK, priceHorizon };
