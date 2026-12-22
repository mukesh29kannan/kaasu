# Kaasu implementation status

The latest product iteration is documented in [PRODUCT_IMPLEMENTATION_FREE.md](./PRODUCT_IMPLEMENTATION_FREE.md). Kaasu stays free, with the existing visual system retained. The prior release review in [RELEASE_REVIEW.md](./RELEASE_REVIEW.md) describes an earlier build, not verification of the current source.

Run `npm run typecheck`, `npm run lint`, `npm run test:unit`, `npm run test:integration`, `npm run test:mobile`, `npm run build` and `npm run test:fullstack` for acceptance. Install mobile dependencies separately with `cd mobile && npm ci` before running `npm run typecheck` and `npm test` from that directory. The mobile suite uses mocked secure storage and network calls. The full-stack suite uses isolated MongoDB, a local email stub and browsers. Physical-device native verification and production deployment remain distinct release gates.
