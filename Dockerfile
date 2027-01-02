# The image is built in two stages: what `build` installs, caches and removes, the Rust toolchain
# among it, stays out of the final one, which takes `/markuplint` from it.
FROM node:26 AS build

# The `node` image ships no Yarn from Node.js 26 on (https://github.com/nodejs/docker-node/pull/2422)
# and no Corepack from Node.js 25 on, so the Yarn that `package.json#packageManager` pins comes from
# a Corepack installed here. The version is exact, like a devDependency, so that a release of
# Corepack changes the image only when Renovate raises it (`customManagers` in
# `.github/renovate.json`). It comes before `COPY` so that a change to the source does not
# install it again.
# renovate: datasource=npm depName=corepack
ARG COREPACK_VERSION=0.37.0
RUN npm install --global corepack@${COREPACK_VERSION} \
    && corepack enable

# For the native code of `@markuplint/js-native`, which `yarn run build` does not build. The linker
# comes with the `node` image. The tag is an exact version: a release of Rust then raises it together
# with its digest, as an update of the digest alone is off (`.github/renovate.json`).
COPY --from=rust:1.101.0@sha256:5acc77a1b13f4770295cabb9bec92ad15fea1f773af2e468a26af954b2fb31be /usr/local/rustup /usr/local/rustup
COPY --from=rust:1.101.0@sha256:5acc77a1b13f4770295cabb9bec92ad15fea1f773af2e468a26af954b2fb31be /usr/local/cargo /usr/local/cargo
ENV RUSTUP_HOME=/usr/local/rustup \
    CARGO_HOME=/usr/local/cargo \
    PATH=/usr/local/cargo/bin:$PATH

COPY . /markuplint

WORKDIR /markuplint

# `HUSKY=0`: the image has no use for the Git hooks that `postinstall` sets up, and a build context
# without `.git` has nothing to set them on.
RUN HUSKY=0 yarn install --immutable
RUN yarn run build
# The Rust sources are of no use after that, and `.dockerignore` lists no tracked file
# (`dockerignore.spec.ts`).
RUN yarn build:js-native \
    && rm -rf crates

FROM node:26

COPY --from=build /markuplint /markuplint

RUN cd /usr/bin && ln -s /markuplint/packages/markuplint/bin/markuplint.mjs

ENTRYPOINT ["markuplint.mjs"]
