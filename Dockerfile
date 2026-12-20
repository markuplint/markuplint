# The image is built in two stages. `build` holds the Rust toolchain that the napi addon of
# `@markuplint/core` needs: `@markuplint/core` has no `build` script, so `yarn run build` alone
# leaves `markuplint` without the `index.cjs` and `*.node` it loads (`crates/CLAUDE.md`). The final
# stage takes `/markuplint` from it without the toolchain or the Cargo outputs.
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

# The stable toolchain, as CI builds the addon with (`test.yml`). Rustup's toolchains run on any
# glibc the `node` image has, and the linker (`cc`) comes with the `node` image.
COPY --from=rust:1 /usr/local/rustup /usr/local/rustup
COPY --from=rust:1 /usr/local/cargo /usr/local/cargo
ENV RUSTUP_HOME=/usr/local/rustup \
    CARGO_HOME=/usr/local/cargo \
    PATH=/usr/local/cargo/bin:$PATH

COPY . /markuplint

WORKDIR /markuplint

# `HUSKY=0`: the image has no use for the Git hooks that `postinstall` sets up, and a build context
# without `.git` has nothing to set them on.
RUN HUSKY=0 yarn install --immutable
# The release build, as the image is for use and not for tests. `crates/target` is removed in the
# same layer: the final stage takes `/markuplint` whole.
RUN cd packages/@markuplint/core \
    && yarn build:napi \
    && rm -rf /markuplint/crates/target
RUN yarn run build

FROM node:26

COPY --from=build /markuplint /markuplint

RUN cd /usr/bin && ln -s /markuplint/packages/markuplint/bin/markuplint.mjs

ENTRYPOINT ["markuplint.mjs"]
