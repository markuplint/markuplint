# The image is built in two stages: what `build` installs, caches and removes stays out of the final
# one, which takes `/markuplint` from it.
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

COPY . /markuplint

WORKDIR /markuplint

# `HUSKY=0`: the image has no use for the Git hooks that `postinstall` sets up, and a build context
# without `.git` has nothing to set them on.
RUN HUSKY=0 yarn install --immutable
RUN yarn run build
# The Rust sources, most of them of another repository. Nothing that the image runs is built from
# them, and `.dockerignore` lists no tracked file (`dockerignore.spec.ts`).
RUN rm -rf crates

FROM node:26

COPY --from=build /markuplint /markuplint

RUN cd /usr/bin && ln -s /markuplint/packages/markuplint/bin/markuplint.mjs

ENTRYPOINT ["markuplint.mjs"]
