# Markuplint website

The source of the Markuplint website (<https://markuplint.dev/>).

## Development

Install the dependencies:

```shell
yarn install
```

Start a development server for the English website:

```shell
yarn run site:start
```

For another language, specify the `--locale` option:

```shell
yarn run site:start --locale ja
```

## `.env`

You can set these variables in a `.env` file:

- `NEXT_VERSION`: Builds the website as the next version. It must be set in the **Environment variables** of [next.markuplint.dev](https://next.markuplint.dev) on Netlify.
- `GITHUB_ACCESS_TOKEN_MARKUPLINT`: The GitHub personal access token used to get the contributors from the GitHub API. It needs access to the [markuplint/markuplint](https://github.com/markuplint/markuplint) repository.
