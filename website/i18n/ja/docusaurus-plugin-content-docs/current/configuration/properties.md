# プロパティを設定する

## クイックリファレンス

ほとんどのプロジェクトでは、いくつかのプロパティだけで十分です。やりたいことに応じて使うプロパティを選んでください。

| やりたいこと                           | プロパティ                                                     |
| -------------------------------------- | -------------------------------------------------------------- |
| プリセットを使う                       | [`extends`](#extends)                                          |
| ルールを有効化・カスタマイズする       | [`rules`](#rules)                                              |
| フレームワーク（React、Vueなど）で使う | [`parser`](#parser) + [`specs`](#specs)                        |
| 特定の要素にルールを適用する           | [`nodeRules`](#noderules)、[`childNodeRules`](#childnoderules) |
| カスタムコンポーネントを検証する       | [`pretenders`](#pretenders)                                    |
| ファイルをリント対象から除外する       | [`excludeFiles`](#excludefiles)                                |
| ディレクトリごとに設定を上書きする     | [`overrides`](#overrides)                                      |

## すべてのプロパティ

```json class=config
{
  "extends": [],
  "plugins": [],
  "parser": {},
  "parserOptions": {},
  "specs": {},
  "excludeFiles": [],
  "severity": {},
  "rules": {},
  "nodeRules": [],
  "childNodeRules": [],
  "pretenders": [],
  "overrideMode": "reset",
  "overrides": {}
}
```

| プロパティ                              | 初期ガイド                                                                                                                 | インターフェイス                              |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| [**`extends`**](#extends)               | [プリセットをつかう](/docs/guides/presets)                                                                                 | [インターフェイス](#extends/interface)        |
| [**`plugins`**](#plugins)               | [カスタムルールを使う](/docs/guides/applying-rules#using-custom-rules), [カスタムルールをつくる](/docs/guides/custom-rule) | [インターフェイス](#plugins/interface)        |
| [**`parser`**](#parser)                 | [HTML以外で使う](/docs/guides/beyond-html)                                                                                 | [インターフェイス](#parser/interface)         |
| [**`parserOptions`**](#parseroptions)   | -                                                                                                                          | [インターフェイス](#parseroptions/interface)  |
| [**`specs`**](#specs)                   | [HTML以外で使う](/docs/guides/beyond-html)                                                                                 | [インターフェイス](#specs/interface)          |
| [**`excludeFiles`**](#excludefiles)     | [ファイルの除外](/docs/guides/ignoring-code#ignoring-file)                                                                 | [インターフェイス](#excludefiles/interface)   |
| [**`severity`**](#severity)             | -                                                                                                                          | [インターフェイス](#severity/interface)       |
| [**`rules`**](#rules)                   | [ルールを適用する](/docs/guides/applying-rules)                                                                            | [インターフェイス](#rules/interface)          |
| [**`nodeRules`**](#noderules)           | [部分的な適用](/docs/guides/applying-rules#applying-rules-to-specific-elements)                                            | [インターフェイス](#noderules/interface)      |
| [**`childNodeRules`**](#childnoderules) | [部分的な適用](/docs/guides/applying-rules#applying-rules-to-specific-elements)                                            | [インターフェイス](#childnoderules/interface) |
| [**`pretenders`**](#pretenders)         | [プリテンダー（偽装機能）](/docs/guides/beyond-html#pretenders)                                                            | [インターフェイス](#pretenders/interface)     |
| [**`overrideMode`**](#overridemode)     | [ルールを上書きして無効化](/docs/guides/ignoring-code#overriding-to-disable-rules)                                         | [インターフェイス](#overridemode/interface)   |
| [**`overrides`**](#overrides)           | [ルールを上書きして無効化](/docs/guides/ignoring-code#overriding-to-disable-rules)                                         | [インターフェイス](#overrides/interface)      |

## パスの解決 {#resolving-specified-paths}

<!-- textlint-disable ja-technical-writing/max-comma -->

[`extends`](#extends)、[`plugins`](#plugins)、[`parser`](#parser)、[`specs`](#specs)、[`excludeFiles`](#excludefiles)はパスを指定できます。そのうち`extends`、`plugins`、`parser`、`specs`の4つでは、パスの代わりにnpmパッケージを指定できます。

<!-- textlint-enable  ja-technical-writing/max-comma -->

`.`または`..`のセグメントで始まる相対パスと絶対パスは、常にパスとして解決されます。パッケージとしてのインポートは試行されません。一致するものを除外する`!`で始まる値も同様です。それ以外の値は、`excludeFiles`を除いて、まずパッケージとしてインポートされます。パッケージが存在しないなどの理由で失敗した場合は、**文字列が単なるパスとして解決されます**。相対パスは、設定ファイルのあるディレクトリが基準となります。globパターンでは、そのディレクトリの名前は`[site]`や`{a,b}`であってもパターンとして扱われません。

パッケージは、設定ファイルのあるディレクトリから探し、なければMarkuplintがインストールされている場所から探します。そのため、モノレポのワークスペースにある設定ファイルでは、そのワークスペースが依存しているパッケージを指定できます。Markuplintのパッケージ（`@markuplint/…`）のうち、Markuplint本体とメジャーバージョンが違うものは使われません。

[`overrides`](#overrides)の中で指定したこれらのプロパティも同じように解決されます。[`pretenders`](#pretenders)の`files`・[`scan`の`files`](#pretenders/scan)・[`globalComponents`](#pretenders/global-components)と、[`pretenders.data`](#pretenders/data)の各要素の`filePath`も同様です。`pretenders`の`imports`に指定したパッケージも、同じ順で探します。基準となるのは、それらを書いた設定ファイルのあるディレクトリです。ほかの設定ファイルが`extends`にパスを書いて読み込む場合も変わりません。ファイルを持たない設定（APIの`config`オプションと`defaultConfig`オプション）では、パッケージもパスも作業ディレクトリが基準となります。

パッケージとして読み込む設定と、プラグインが提供する設定では、基準が2つに分かれます。

- 設定が指定するパッケージとファイル（`parser`の`./parser.js`など）と、`pretenders.data`の`filePath`は、その設定のファイルがあるディレクトリが基準となります。
- globパターン（`excludeFiles`、`overrides`のキー、`pretenders`の`scan`と`globalComponents`）は、利用するプロジェクトのファイルを指すものなので、作業ディレクトリが基準となります。作業ディレクトリとは、コマンドを実行したディレクトリです。モノレポでは、`./dist/**`の指すディレクトリが、ルートで実行したときとワークスペースで実行したときで変わります。

APIに渡す設定とプラグインが提供する設定の`excludeFiles`では、`dist`のようにスラッシュのないパターンは、どのディレクトリにあっても一致します。作業ディレクトリの直下だけを指定するときは、`./dist`と書きます。

## 各プロパティの詳細

### `extends`

[プリセット](/docs/guides/presets)を適用するときや、プロジェクト間で設定を共有するときに使います。ほとんどのプロジェクトで必要になります。

ほかの設定ファイルの[パス](#resolving-specified-paths)を指定すると、その設定がマージされます。

```json class=config
{
  "extends": [
    // ローカルファイルとして読み込む
    "../../.markuplintrc",
    // パッケージとして読み込む
    "third-party-config"
  ]
}
```

`markuplint:`で始まる名前を指定すると、Markuplintの[プリセット](/docs/guides/presets)が読み込まれます。

```json class=config
{
  "extends": ["markuplint:recommended"]
}
```

`plugin:`で始まる名前を指定すると、プラグインの設定が読み込まれます。スラッシュの前はプラグインの名前空間です。スラッシュの後ろは、そのプラグイン内の設定名です。

```json class=config
{
  "extends": ["plugin:third-party-plugin-name/config-name"],
  "plugins": ["third-party-plugin"]
}
```

#### インターフェイス {#extends/interface}

```ts
interface Config {
  extends?: string[];
}
```

### `plugins`

[カスタムルール](/docs/guides/custom-rule)やサードパーティのプラグインを読み込むときに使います。

パッケージ名または[パス](#resolving-specified-paths)を指定します。プラグインに設定がある場合は、`settings`に指定できます。

```json class=config
{
  "plugins": [
    "third-party-plugin",
    "@third-party/markuplint-plugin",
    {
      "name": "third-party-plugin2",
      "settings": {
        "foo": "bar"
      }
    },
    "./path/to/local-plugin.js",
    {
      "name": "./path/to/local-plugin.js2",
      "settings": {
        "foo": "bar"
      }
    }
  ]
}
```

#### インターフェイス {#plugins/interface}

```ts
interface Config {
  plugins?: (
    | string
    | {
        name: string;
        settings?: Record<string, string | number | boolean | Object>;
      }
  )[];
}
```

### `parser`

JSX、Vue、Svelte、Pugなど、素のHTML以外のファイルを検査するときに使います。詳しくは[HTML以外で使う](/docs/guides/beyond-html)を参照してください。

キーには、対象ファイルにマッチする正規表現を指定します（例では拡張子を使っています）。値には、[パーサー](/docs/guides/beyond-html#supported-syntaxes)の[パス](#resolving-specified-paths)またはパッケージ名を指定します。`/regex/flags`の形式のキーでは、フラグ`d`・`g`・`i`・`m`・`s`・`u`・`v`・`y`を指定できます。

```json class=config
{
  "parser": {
    "\\.pug$": "@markuplint/pug-parser",
    "\\.[jt]sx?$": "@markuplint/jsx-parser",
    "\\.vue$": "@markuplint/vue-parser",
    "\\.svelte$": "@markuplint/svelte-parser",
    "\\.ts$": "@markuplint/tagged-template-literal-parser",
    "\\.ext$": "./path/to/custom-parser/any-lang.js"
  }
}
```

#### インターフェイス {#parser/interface}

```ts
interface Config {
  parser?: {
    [regex: string]: string;
  };
}
```

### `parserOptions`

パーサーのオプションを設定します。このプロパティが必要になることはほとんどありません。

```json class=config
{
  "parserOptions": {
    "ignoreFrontMatter": true,
    "authoredElementName": ["AuthoredElement"]
  }
}
```

#### `ignoreFrontMatter`

`true`を指定すると、パーサーはソースコードの先頭にある[フロントマター](https://jekyllrb.com/docs/front-matter/)を無視します。デフォルトは`false`です。その場合、HTMLのフロントマターはテキストとして扱われます。そのため、DOCTYPEや`<head>`など、テキストの後ろに置けないものをルールが報告します。

```html
---
prop: value
---

<html>
  ...
</html>
```

#### `authoredElementName`

ReactやVueなどでは、小文字だけの名前を付けたコンポーネントは、ネイティブのHTML要素として扱われます。コンポーネント名は通常、大文字で始めます。ただし、パーサーごとに固有のパターンもあります（例: Vueの[Built-in Special Elements](https://vuejs.org/api/built-in-special-elements.html)）。別の命名パターンが必要な場合は、`authoredElementName`オプションに指定してください。デフォルトは`undefined`です。

指定したパターンは、パーサー自身のパターンに追加されず、**置き換わります**。たとえば`["custom"]`を指定した場合、パーサーがコンポーネントとみなしていたタグ（Vueの`<FooBar>`など）は、指定したパターンにも一致しない限り、コンポーネントではなくなります。

パターンは次の形式で指定できます。

- 文字列は名前として扱われ、タグ名全体に一致します。`"custom"`は`<custom>`に一致し、`<my-custom>`には一致しません。
- `"/^My/"`のような正規表現リテラル形式の文字列は、正規表現として扱われます。フラグは`d`・`g`・`i`・`m`・`s`・`u`・`v`・`y`です。この形式を受け付けるほかの設定でも同じです。
- JavaScriptの設定ファイルでは、`RegExp`や関数も指定できます。

以前のバージョンでは、文字列はタグ名の一部に一致する正規表現として扱われていました。そのつもりで`"^My"`と書いていた場合は、`"/^My/"`に書き直してください。

JSXとMDXでは、JSXコンパイラーと同じ基準で判定されます。コンポーネントになるのは、小文字のASCII文字で始まらず、`-`も含まない名前です。`.`を含む名前はメンバー式です。そのため、`<$Ui>`・`<_Ui>`・`<Éa>`・`<Tabs.Root>`はコンポーネントです。

`-`を含む名前は、組み込み要素の名前です。`<Foo-bar>`はHTML要素、`<my-widget.v2>`はカスタム要素です。以前のバージョンでは、どちらもコンポーネントとみなされていました。以前の判定に戻すには、パーサーのパターンを置き換える`authoredElementName`に、以前のパターンを指定してください。`["/^[A-Z]|\\./"]`を指定すると、大文字で始まる名前と`.`を含む名前がコンポーネントとみなされます。

```json class=config
{
  "parserOptions": {
    "authoredElementName": ["custom", "mine"]
  }
}
```

```html
<template>
  <custom><!-- 指定がない場合はネイティブのHTML要素として扱われます。 --></custom>
  <mine><!-- 指定がない場合はネイティブのHTML要素として扱われます。 --></mine>
</template>
```

#### インターフェイス {#parseroptions/interface}

```ts
interface Config {
  parserOptions?: {
    ignoreFrontMatter?: boolean;
    authoredElementName?: string | RegExp | Function | (string | RegExp | Function)[];
  };
}
```

### `specs`

React、Vue、Svelteなど、独自の属性を持つフレームワークを使うときに指定します。通常は`parser`と一緒に指定します。

キーには、対象ファイルにマッチする正規表現を指定します（例では拡張子を使っています）。値には、[スペック](/docs/guides/beyond-html#supported-syntaxes)の[パス](#resolving-specified-paths)またはパッケージ名を指定します。`/regex/flags`の形式のキーでは、フラグ`d`・`g`・`i`・`m`・`s`・`u`・`v`・`y`を指定できます。

```json class=config
{
  "specs": {
    "\\.vue$": "@markuplint/vue-spec",
    "\\.ext$": "./path/to/custom-specs/any-lang.js"
  }
}
```

#### インターフェイス {#specs/interface}

```ts
interface Config {
  specs?: {
    [regex: string]: string;
  };
}
```

<details>
<summary><code>v1.x</code>までの構文（非推奨）</summary>

配列または文字列でも指定できますが、**非推奨**です。

```json class=config
{
  // 非推奨
  "specs": ["@markuplint/vue-spec", "./path/to/custom-specs/any-lang"]
}
```

```json class=config
{
  // 非推奨
  "specs": "@markuplint/vue-spec"
}
```

</details>

### `excludeFiles`

自動生成されたファイルやサードパーティのコードなど、特定のファイルやディレクトリを検査から除外するときに使います。

**相対パスか絶対パス**を指定します。相対パスは、設定ファイルのあるディレクトリが基準となります（例外は[パスの解決](#resolving-specified-paths)を参照）。glob形式も使えます。`!`を付けると否定になります。後から指定したものが優先されます。パターンは[`.gitignore`の仕様](https://git-scm.com/docs/gitignore)に従い、[node-ignore](https://github.com/kaelzhang/node-ignore)で解決されます。

```json class=config
{
  "excludeFiles": ["./ignore.html", "./ignore/*.html", "!./ignore/no-ignore.html"]
}
```

パターンの中の`[`は、文字の集合の始まりを表します。`[id]`のような名前のディレクトリを指定するときは、それぞれの`[`を`[[]`と書きます（`./app/[[]id]/*.html`、`[[...slug]]`なら`./app/[[][[]...slug]]/*.html`）。`\`はどの環境でも区切り文字で、エスケープにはなりません。

#### インターフェイス {#excludefiles/interface}

```ts
interface Config {
  excludeFiles?: string[];
}
```

### `severity`

パースエラーなど、診断のカテゴリごとにデフォルトの深刻度を変えるときに使います。[インターフェイス](#severity/interface)にない値は無視され、`config-error`として報告されます。`null`は、指定しない場合と同じです。

#### `parseError`

パースエラーの深刻度です。`"off"`または`false`を指定すると、パースエラーは報告されません。致命的でないエラーは、このオプションを設定するまで報告されません。これには、コンパイラーが受け付けないマークアップに対してフレームワークのパーサーが報告するエラー（例: Vueのテンプレート内の`<style>`）も含まれます。コードの一覧は[`parse-error`](/docs/migration/v4-to-v5/rules/parse-error)を参照してください。コードごとに深刻度を変えるには、コードをキーにしたオブジェクトを指定します。書かなかったコードは報告されず、致命的なエラーは`"error"`のままです。

```json class=config
{
  "severity": {
    "parseError": "warning"
  }
}
```

#### `deprecation`

非推奨のルール名に関する通知の深刻度です。対象は、v5でルール体系が再設計される前の名前です。現在も使えますが、v6で削除される予定です。デフォルトは`"warning"`です。`"off"`または`false`を指定すると、この通知は報告されません。

```json class=config
{
  "severity": {
    "deprecation": "off"
  }
}
```

#### インターフェイス {#severity/interface}

```ts
interface Config {
  severity?: {
    parseError?: DiagnosticSeverity | { [code: string]: DiagnosticSeverity };
    deprecation?: DiagnosticSeverity;
  };
}

type DiagnosticSeverity = 'error' | 'warning' | 'info' | 'off' | boolean;
```

### `rules`

個別の[ルール](/docs/guides/applying-rules)を有効または無効にするときや、カスタマイズするときに使います。各ルールの値は、文字列、数値、配列のいずれかです。

`false`を指定すると、ルールは**無効**になります。`true`を指定すると、各ルールの**デフォルト値**が適用されます。

```json class=config
{
  "rules": {
    "rule-name": "value" // ここにルール名と値を設定します
  }
}
```

詳細を指定する場合は、**オブジェクト**を使います。

```json class=config
{
  "rules": {
    "rule-name": {
      "value": "any-value",
      "severity": "error",
      "options": {
        "any-option": "any-optional-value"
      }
    }
  }
}
```

#### `value`

省略可能です。省略した場合は、各ルールの**デフォルト値**が適用されます。そのため、`severity`や`options`だけを指定してもルールは有効になります。マージ元の設定（`extends`など）が`false`でも同じです。ルールを無効にするには`"rule-name": false`と書きます。

#### `severity`

`"error"`、`"warning"`、`"info"`のいずれかを指定します。省略可能です。省略した場合は、各ルールの**デフォルトの深刻度**が適用されます。`"warn"`のようなほかの値を指定した場合も同じで、間違いはルールID `config-error`の警告として報告されます。ルールを無効にするには、`"severity": "off"`ではなく`"rule-name": false`と書きます。`null`は、省略した場合と同じです。

#### `options`

ルールが定義する**オブジェクト**を指定します。省略可能です。一部のフィールドは、デフォルト値を持つ場合があります。

<details>
<summary>非推奨の<code>option</code>フィールド</summary>

`option`フィールドは、`v3.0.0`で`options`に置き換えられました。互換性のために`option`も使えますが、**非推奨**です。代わりに`options`を使ってください。

</details>

#### ルール名について

ルール名にスラッシュが含まれる場合、そのルールはプラグインのルールか、[名前付きルール](#named-rules-from-presets)です。プラグインのルールでは、スラッシュの前はプラグインの名前空間です。スラッシュの後ろは、そのプラグイン内のルール名です。

```json class=config
{
  "plugins": ["third-party-plugin", "./path/to/local-plugin.js"],
  "rules": {
    "core-rule-name": true,
    "third-party-plugin/rule-name": true,
    "named-plugin-imported-form-local/rule-name": true
  }
}
```

#### プリセットの名前付きルール {#named-rules-from-presets}

プリセットは、`namespace/rule-name`形式の名前付きルールを定義しています。この名前は違反レポートに表示されます。名前付きルールは、`rules`プロパティで個別にカスタマイズできます。

```json class=config
{
  "extends": ["markuplint:recommended"],
  "rules": {
    // プリセットの特定の名前付きルールを無効化
    "a11y/html-lang": false,

    // 名前付きルールの深刻度を変更
    "html-standard/head-charset-utf8": { "severity": "warning" },

    // ワイルドカードで名前空間内のすべての名前付きルールを無効化
    "a11y/*": false,

    // ベースルール名で無効化（詳細は下記参照）
    "no-duplicate-id": false
  }
}
```

##### ベースルール名による無効化 {#disable-by-base-rule-name}

ベースルール名に`false`を指定すると、そのルールを含むすべての名前付きルールグループの中で無効になります。たとえば、プリセットに次の定義があるとします。

```json class=config
{
  "rules": {
    "my-checks/validation": {
      "rules": {
        "no-duplicate-id": true,
        "no-invalid-attr-value": true
      }
    }
  }
}
```

設定に`"no-duplicate-id": false`を追加すると、次のように設定した場合と同じ結果になります。

```json class=config
{
  "rules": {
    "my-checks/validation": {
      "rules": {
        "no-duplicate-id": false,
        "no-invalid-attr-value": true
      }
    }
  }
}
```

同じグループの`no-invalid-attr-value`は有効のままです。この動作はすべてのグループに適用されます。`a11y/id-duplication`と`html-standard/id-duplication`の両方がベースルール`no-duplicate-id`を含む場合は、両方とも無効になります。これは後方互換性のための動作です。

一覧は[プリセット内の名前付きルール](/docs/guides/presets#named-rules)を参照してください。

#### 名前付きルールグループ {#named-rule-groups}

独自の名前付きルールグループを定義するには、`/`を含むキーに、`rules`フィールドを持つ値を指定します。1つ以上のベースルールを1つの名前空間にまとめて、チェックごとに制御したり、メタデータを付けたりできます。

```json class=config
{
  "rules": {
    "my-project/no-accesskey": {
      "specConformance": "non-normative",
      "rules": {
        "no-restricted-attr": {
          "options": { "disallowAttrs": ["accesskey"] }
        }
      }
    }
  }
}
```

##### `specConformance` {#spec-conformance}

`'normative'`または`'non-normative'`を指定します。省略可能です。チェックがHTML仕様の規範的な要件と規範的でない要件のどちらに関するものかを示すメタデータです。違反レポートに含まれますが、深刻度には影響しません。

- `'normative'`: MUSTやREQUIREDの要件に対応するチェック。
- `'non-normative'`: SHOULDやRECOMMENDEDの要件に対応するチェック。

Markuplintの組み込みプリセットでは、HTML仕様に基づくルールにこの値が設定されています。独自の設定でも指定できます。たとえば、MarkuplintがHTML仕様の更新にまだ対応していない場合や、Markuplintをバージョンアップできない場合に使えます。

:::warning
このフィールドは、HTML仕様に基づくチェックにだけ指定してください。カスタムルールやプロジェクト独自のルールには指定しないでください。違反レポートで準拠レベルを見た人が、HTML仕様の要件だと誤解するおそれがあります。
:::

##### `severity`

`'error'`、`'warning'`、`'info'`のいずれかを指定します。省略可能です。指定すると、グループ内のすべてのルールのデフォルトの深刻度を上書きします。ほかの値は無視され、`config-error`として報告されます。ただし`null`は、省略した場合と同じです。

##### `rules`

必須です。1つ以上のベースルールを、[`rules`](#rules)プロパティのエントリと同じ形式で指定します。名前付きルールグループを入れ子にはできません。

##### 複数エントリの命名規則

名前付きルールグループのエントリが1つの場合は、グループのキーがそのままルール名になります。2つ以上の場合、各エントリの名前は`グループキー/ベースルール名`です。グループのキーはグループ名になります。

```json class=config
{
  "rules": {
    // 単一エントリ: ルール名は "my-project/no-accesskey"
    "my-project/no-accesskey": {
      "rules": { "no-restricted-attr": { "options": { "disallowAttrs": ["accesskey"] } } }
    },
    // 複数エントリ: ルール名は "my-project/checks/no-duplicate-attr"
    // と "my-project/checks/class-naming"
    "my-project/checks": {
      "rules": {
        "no-duplicate-attr": true,
        "class-naming": "/[a-z]+/"
      }
    }
  }
}
```

グループ名を使うと、グループのすべてのエントリをまとめて無効にできます。

```json class=config
{
  "rules": {
    "my-project/checks": false
  }
}
```

#### 複数のグループが同じルールを含む場合 {#accumulation}

複数の名前付きルールグループが同じベースルールを含む場合があります（例: `a11y/id-duplication`と`html-standard/id-duplication`）。その場合は、それぞれが独立して実行され、両方が違反を報告します。名前付きルールは個別に制御できます。

```json class=config
{
  "extends": ["markuplint:a11y", "markuplint:html-standard"],
  "rules": {
    // a11yのルールだけを無効化。html-standardのルールは有効のまま
    "a11y/id-duplication": false
  }
}
```

#### インターフェイス {#rules/interface}

```ts
interface Config {
  rules?: {
    [ruleName: string]: Rule<T, O> | NamedRuleGroup;
  };
}

type Rule<T, O> =
  | boolean
  | T
  | {
      severity?: 'error' | 'warning' | 'info';
      value?: T;
      options?: O;
      reason?: string;
      reasonOnly?: boolean;
    };

type NamedRuleGroup = {
  specConformance?: 'normative' | 'non-normative';
  severity?: 'error' | 'warning' | 'info';
  rules: {
    [ruleName: string]: Rule<T, O>;
  };
};
```

### `nodeRules`

`<main>`には厳しいルールを、古いコンポーネントには緩いルールを適用するなど、特定の要素に別のルールを適用するときに使います。使い方は[部分的な適用](/docs/guides/applying-rules#applying-rules-to-specific-elements)を参照してください。値が配列であることに注意してください。

各エントリには、[`selector`](#selector)か[`regexSelector`](#regexselector)のどちらかと、`rules`フィールドが必要です。`rules`には、個別のルールを[`rules`](#rules)プロパティのエントリと同じ形式で指定します。[名前付きルールグループ](#named-rule-groups)は定義できません。

ただし、プリセットが作成した名前付きルールは、ベースルール名か名前空間のワイルドカードで制御できます。

- ベースルール名: `"no-unknown-role": false`は、名前付きルール`a11y/wai-aria/non-existent-role`を無効にします。`no-unknown-role`を含むほかの名前付きルールも、すべて無効になります。
- 名前空間のワイルドカード: `"a11y/*": false`は、`a11y/`名前空間のすべての名前付きルールを無効にします。
- オプション: `"no-unknown-role": { "options": { ... } }`は、`no-unknown-role`を含む名前付きルールにオプションを適用します。

:::note
名前空間のワイルドカードには`false`だけを指定できます。オプションを指定するには、ベースルールか名前付きルールの名前を使ってください。
:::

```json class=config
{
  "nodeRules": [
    {
      "selector": "main",
      "rules": {
        "class-naming": "/[a-z]+(__[a-z]+)?/"
      }
    }
  ]
}
```

#### `name`

`/`を含む文字列（例: `a11y/html-lang`）を指定します。省略可能です。指定すると**名前付きルール**が作成され、[`rules`](#rules)プロパティで個別に設定できるようになります。主にプリセットのためのフィールドです。

`rules`フィールドのエントリが1つの場合は、この名前がそのままルール名になります。2つ以上の場合は、各エントリの名前が`name/ベースルール名`になり、この名前はグループ名になります。`rules["グループ名"]: false`で、グループをまとめて無効にできます。

#### `specConformance`

名前付きルールグループの[`specConformance`](#spec-conformance)と同じです。

#### `rules` {#to-some-rules}

必須です。個別のルールを[`rules`](#rules)プロパティのエントリと同じ形式で指定します。[名前付きルールグループ](#named-rule-groups)は定義できませんが、ベースルール名と名前空間のワイルドカードは使えます。詳しくは[`nodeRules`](#noderules)を参照してください。

#### `selector`

対象にマッチする[**セレクタ**](/docs/guides/selectors)を指定します。[`regexSelector`](#regexselector)を使わない場合は必須です。

#### `regexSelector`

対象にマッチする**正規表現**を指定します。[`selector`](#selector)を使わない場合は必須です。

`nodeName`、`attrName`、`attrValue`の各フィールドに正規表現を指定します。どれも省略できます。複数を指定した場合はAND条件になります。レンダリング時まで決まらない値（`class={c}`）は、`attrValue`に一致しません（[セレクタ](/docs/guides/selectors#selectors-that-the-markup-does-not-decide)を参照）。

正規表現はスラッシュで囲みます。囲まない場合は、単なる文字列として扱われます。フラグは`d`・`g`・`i`・`m`・`s`・`u`・`v`・`y`を指定できます（例: `/^data-/i`）。HTMLの属性名など、大文字と小文字を区別しない照合では、指定したフラグに`i`が追加されます。

```json class=config
{
  "nodeRules": [
    {
      "regexSelector": {
        "nodeName": "/^[a-z]+$/",
        "attrName": "/^[a-z]+$/",
        "attrValue": "/^[a-z]+$/"
      },
      "rules": {
        "any-rule": "any-value"
      }
    }
  ]
}
```

:::tip

正規表現でキャプチャした文字列を、[`rules`](#rules)プロパティの値に展開できます。値は[Mustache](https://mustache.github.io/)形式で書きます。変数名は、キャプチャの番号の前に`$`を付けたものです。

```json class=config
{
  "nodeRules": [
    {
      "regexSelector": {
        "attrName": "/^data-([a-z]+)$/"
      },
      "rules": {
        "any-rule": "It is {{ $1 }} data attribute",
        "any-rule2": {
          "value": "It is {{ $1 }} data attribute",
          "severity": "error"
        }
      }
    }
  ]
}
```

**名前付きキャプチャグループ**も使えます。グループの名前が変数名になります。

```json class=config
{
  "nodeRules": [
    {
      "regexSelector": {
        "attrName": "/^data-(?<dataName>[a-z]+)$/"
      },
      "rules": {
        "any-rule": "It is {{ dataName }} data attribute"
      }
    }
  ]
}
```

:::

:::caution

**名前付きキャプチャグループ**を推奨します。番号付きキャプチャは、番号が衝突して上書きされることがあります。

```json class=config
{
  "nodeRules": [
    {
      "regexSelector": {
        "attrName": "/^data-([a-z]+)$/", // `$1`になります
        "attrValue": "/^(.+)$/" // ここも`$1`になり、`$1`は上書きされます
      },
      "rules": {
        "any-rule": "It is {{ $1 }} data attribute, and value is {{ $1 }}"
      }
    },
    {
      "regexSelector": {
        "attrName": "/^data-(?<dataName>[a-z]+)$/", // `dataName`になります
        "attrValue": "/^(?<dataValue>.+)$/" // `dataValue`になります
      },
      "rules": {
        "any-rule": "It is {{ dataName }} data attribute, and value is {{ dataValue }}"
      }
    }
  ]
}
```

:::

`combination`フィールドを使うと、より複雑な条件で要素を選べます。

```json class=config
{
  "nodeRules": [
    {
      "regexSelector": {
        "nodeName": "img",
        "combination": {
          "combinator": ":has(~)",
          "nodeName": "source"
        }
      }
    }
  ]
}
```

上記はCSSのセレクタ`img:has(~ source)`と同等です。

`combinator`には次の値を指定できます。

<!-- textlint-disable ja-technical-writing/max-kanji-continuous-len -->

- `" "`: 子孫結合子
- `">"`: 子結合子
- `"+"`: 後方隣接兄弟結合子
- `":has(+)"`: 前方隣接兄弟結合子
- `"~"`: 後方兄弟結合子
- `":has(~)"`: 前方兄弟結合子

<!-- textlint-enable ja-technical-writing/max-kanji-continuous-len -->

`combination`は何段でも入れ子にできます。

```json class=config
{
  "nodeRules": [
    {
      "regexSelector": {
        "nodeName": "el1",
        "combination": {
          "combinator": " ",
          "nodeName": "el2",
          "combination": {
            "combinator": ">",
            "nodeName": "el3",
            "combination": {
              "combinator": "+",
              "nodeName": "el4",
              "combination": {
                "combinator": "~",
                "nodeName": "el5"
              }
            }
          }
        }
      }
    }
  ]
}
```

上記はCSSのセレクタ`el1 el2 > el3 + el4 ~ el5`と同等です。

#### インターフェイス {#noderules/interface}

```ts
interface Config {
  nodeRules?: (
    | {
        selector: string;
        name?: string;
        specConformance?: 'normative' | 'non-normative';
        rules: {
          [ruleName: string]: Rule<T, O>;
        };
      }
    | {
        regexSelector: RegexSelector;
        name?: string;
        specConformance?: 'normative' | 'non-normative';
        rules: {
          [ruleName: string]: Rule<T, O>;
        };
      }
  )[];
}

type RegexSelector = {
  nodeName?: string;
  attrName?: string;
  attrValue?: string;
  combination?: RegexSelector & {
    combinator: ' ' | '>' | '+' | '~' | ':has(+)' | ':has(~)';
  };
};
```

### `childNodeRules`

特定の要素の子や子孫にルールを適用するときに使います。たとえば、古いセクションの中だけルールを無効にできます。

[`inheritance`](#inheritance)フィールドに`true`を指定すると、対象の要素の**すべての子孫ノード**に適用されます。指定しなければ、**子ノードだけ**に適用されます。ノードにはテキストとコメントも含まれます。値が配列であることに注意してください。

:::note

このプロパティには、[`nodeRules`](#noderules)プロパティと同じフィールドに加えて、[`inheritance`](#inheritance)フィールドを指定できます。

:::

#### `inheritance`

論理値を指定します。省略可能です。デフォルトは`false`です。

#### インターフェイス {#childnoderules/interface}

```ts
interface Config {
  childNodeRules?: (
    | {
        selector: string;
        inheritance?: boolean;
        name?: string;
        specConformance?: 'normative' | 'non-normative';
        rules: {
          [ruleName: string]: Rule<T, O>;
        };
      }
    | {
        regexSelector: RegexSelector;
        inheritance?: boolean;
        name?: string;
        specConformance?: 'normative' | 'non-normative';
        rules: {
          [ruleName: string]: Rule<T, O>;
        };
      }
  )[];
}
```

### `pretenders`

React、Vue、Svelteなどのカスタムコンポーネントを、ネイティブのHTML要素として検証するときに使います。

[**プリテンダー**](/docs/guides/beyond-html#pretenders)は、カスタムコンポーネントをネイティブのHTML要素のように見せかける機能です。一部のルールが、コンポーネントをレンダリング結果の要素として評価できるようになります。

値はプリテンダー定義の**配列**、または`data`、`scan`などのフィールドを持つ**オブジェクト**のいずれかです。

#### `selector`

対象のコンポーネントにマッチする[**セレクタ**](/docs/guides/selectors)を指定します。必須です。

:::caution[標準のHTML要素は対象外]
セレクタが標準のHTML、SVG、MathMLの要素（`<button>`や`<h1>`など）にマッチするプリテンダーは、警告なしで無視されます。プリテンダーの対象はカスタムコンポーネントだけです。カスタムコンポーネントとは、Web Components、JSX・Vue・Svelteなどのコンポーネント、HTMLの中の仕様にない要素名のことです。詳しくは[移行ガイド](/docs/migration/v4-to-v5/config#pretenders-no-longer-apply-to-standard-html-tags)を参照してください。

Vueのファイルでは、Vue自身が持つネイティブタグのリストを基準に、標準の要素かどうかを判定します。リストにないタグ（`<marquee>`や`<search>`など）は、コンポーネントがインポートまたは登録されていれば、Vueがコンポーネントとして解決します。そのため、プリテンダーが適用されます。
:::

#### `as`

**要素名**または**要素のプロパティ**を指定します。必須です。

```json class=config title="要素名"
{
  "pretenders": [
    {
      "selector": "MyComponent",
      "as": "div"
    }
  ]
}
```

```json class=config title="要素のプロパティ"
{
  "pretenders": [
    {
      "selector": "MyComponent",
      "as": {
        "element": "div",
        "inheritAttrs": true,
        "attrs": [
          {
            "name": "role",
            "value": "region"
          }
        ]
      }
    }
  ]
}
```

#### `as.element`

**要素名**を指定します。必須です。

#### `as.namespace`

`"html"`、`"svg"`、`"math"`のいずれかを指定します。省略可能です。

省略した場合は、コンポーネントを使った場所に同じ名前の要素を書いたときと同じ名前空間になります。`svg`と`math`はそれぞれの名前空間に入り、それ以外は親の名前空間を引き継ぎます（`foreignObject`の中はHTMLです）。コンポーネントに渡した子要素は、それをレンダリングする要素の名前空間になります。

コンポーネントのファイルの最上位や、プリテンダーのないコンポーネントの中では、`g`や`path`のようにSVGにしかない要素は、隣にHTMLの要素がない限りSVGの要素になります（[要素を直接書いたとき](/docs/guides/beyond-html#svg-root)と同じです）。`title`のようにHTMLにもある要素には、`"svg"`を指定してください。

[`slots`](#pretenders/as-slots)の配列に指定した要素は、最も外側の要素の直下にあるものとして扱われます。直下にない要素（`svg`の中の`foreignObject`の内側にある要素など）には、名前空間を指定してください。

#### `as.inheritAttrs`

レンダリングされる要素が、コンポーネントに書いた属性を持つかどうかを論理値で指定します。省略可能です。デフォルトは`false`です。

要素の属性を参照するルール（`meter-value-bounds`、`label-for-references-labelable`など）は、これが`true`のときだけ、プリテンダーの要素を検査します。`true`でなければ、コンポーネントに書いた属性が要素に渡されるかどうかを判別できないためです。要素を`element`で指定した場合も、[`as.elementFromAttr`](#pretenders/as-element-from-attr)で指定した場合も同じです。

ただし、カスタム要素の`slot`属性は、この指定に関係なく使われます。ブラウザがカスタム要素自身の属性として読み取るためです。

```jsx
const MyComponent = props => {
  return <div {...props}>{props.children}</div>;
};
```

```json class=config
{
  "pretenders": [
    {
      "selector": "MyComponent",
      "as": {
        "element": "div",
        "inheritAttrs": true
      }
    }
  ]
}
```

```jsx
<div>
  {/* aria-live="polite"を持つdiv要素として評価されます。 */}
  <MyComponent aria-live="polite">Lorem Ipsam</MyComponent>
</div>
```

#### `as.omitInheritedAttrs`

属性名の配列を指定します。コンポーネント自身が使用し、要素には渡さないpropsの名前です。`as.inheritAttrs`を指定していても、これらは要素の属性になりません。省略可能です。`as.inheritAttrs`がなければ効果はありません。

```jsx
const Text = ({ align, ...rest }) => {
  return <p {...rest} />;
};
```

```json class=config
{
  "pretenders": [
    {
      "selector": "Text",
      "as": {
        "element": "p",
        "inheritAttrs": true,
        "omitInheritedAttrs": ["align"]
      }
    }
  ]
}
```

```jsx
{
  /* <p title="Lorem Ipsam">として評価されます。`align`はTextのpropsで、p要素の属性ではありません。 */
}
<Text align="center" title="Lorem Ipsam">
  Lorem Ipsam
</Text>;
```

名前の大文字と小文字は区別されません。スキャナーはこのフィールドを出力します。JSXスキャナーは、コンポーネントが残りのpropsと一緒に分割代入したprops（`({ align, ...rest }) => <p {...rest} />`の`align`）を、Vue・Svelte・Astroのテンプレートスキャナーは、コンポーネントが宣言したpropsを出力します。

#### `as.dynamicAttrs` {#pretenders/as-dynamic-attrs}

:::caution[実験的機能]
このプロパティは**実験的**であり、将来のリリースで変更される可能性があります。
:::

宣言できない属性を要素が持つ可能性がある場合に、`true`を指定します。省略可能です。デフォルトは`false`です。

コンポーネントが自身のprops以外のオブジェクトを要素に展開する場合や、条件によって属性を付ける場合が該当します。`true`を指定すると、属性が不足しているという報告はされなくなります。

```jsx
const Photo = ({ photo }) => {
  return <img {...getImageProps(photo)} />;
};
```

```json class=config
{
  "pretenders": [
    {
      "selector": "Photo",
      "as": {
        "element": "img",
        "dynamicAttrs": true
      }
    }
  ]
}
```

```jsx
{
  /* <img {...不明}>として評価されます。`alt`がなくても報告されません。 */
}
<Photo photo={photo} />;
```

このフィールドは、スキャナーが出力します。

#### `as.elementFromAttr` {#pretenders/as-element-from-attr}

属性名を指定します。省略可能です。

コンポーネントを使う側で書いたその属性の値が、要素名になります。属性が書かれていない場合は、`as.element`の要素になります。この属性はコンポーネント自身が使用するpropなので、`as.inheritAttrs`を指定していても要素の属性にはなりません。

値が空の場合や、レンダリングするまで確定しない場合（`as={tag}`）は、要素を特定できません。その場合、コンポーネントはプリテンダーがないものとして評価されます。コンポーネント名（`as="Link"`）はコンポーネントとして扱われます。

```jsx
const Text = ({ as: Tag = 'p', ...rest }) => {
  return <Tag {...rest} />;
};
```

```json class=config
{
  "pretenders": [
    {
      "selector": "Text",
      "as": {
        "element": "p",
        "elementFromAttr": "as",
        "inheritAttrs": true
      }
    }
  ]
}
```

```jsx
<Text>{/* <p>として評価されます */}</Text>
<Text as="h2">{/* <h2>として評価されます */}</Text>
```

#### `as.attrs`

配列を指定します。レンダリングされる要素は、指定した属性を持つものとして評価されます。省略可能です。

```jsx
const MyPicture = () => {
  return <img src="path/to/file.png" alt="Lorem ipsam" />;
};
```

```json class=config
{
  "pretenders": [
    {
      "selector": "MyPicture",
      "as": {
        "element": "img",
        "attrs": [
          {
            "name": "src"
          },
          {
            "name": "alt",
            "value": "Lorem ipsam"
          }
        ]
      }
    }
  ]
}
```

```jsx
<div>
  {/* src属性とalt="Lorem ipsam"を持つimg要素として評価されます。 */}
  <MyPicture />
</div>
```

#### `as.attrs[].name`

属性名を指定します。必須です。

#### `as.attrs[].value`

属性値を指定します。省略可能です。省略した場合、その属性は真偽値属性になります。

- 文字列: 静的な値です。
- `{ "fromAttr": "name" }`: コンポーネントに書かれたその属性の値です。値がリテラル（`<MyButton kind={false} />`）であれば、コンポーネントがその値を渡すため、要素の属性に直接書いた場合と同じ結果になります。それ以外の式（`<MyButton kind={kind} />`）であれば、動的な値になります。コンポーネントにその属性がない場合、要素の属性は空の値になります。
- `{ "fromAttr": "name", "omitIfMissing": true }`: 上と同じですが、コンポーネントにその属性がない場合は、要素もその属性を持ちません。省略可能なpropをそのまま渡すコンポーネントに使います（`<button type={kind}>`は、`kind`が`undefined`のとき`type`を持ちません）。
- `{ "expression": "code" }`: コンポーネントのソースコードで、属性の値として書かれているコードです。`aria-busy={true}`なら`{ "expression": "true" }`、`tabIndex={selected ? 0 : -1}`なら`{ "expression": "selected ? 0 : -1" }`です。コードの中のリテラル（`true`、`false`、`null`、`undefined`、文字列、数値）は、要素に直接書いた場合と同じく、フレームワークのレンダリング結果に従って扱われます。たとえば、`aria-busy={true}`は`aria-busy="true"`になり、`disabled={false}`は属性なしになります。`aria-busy`では、`{ "expression": "\"true\"" }`と`{ "expression": "true" }`は同じです。それ以外のコードは動的な値です。スキャナーが生成する形式なので、手で書くことはあまりありません。
- `{ "dynamic": true }`: 属性は存在するものの、値がレンダリングするまで確定せず、コードも不明な場合に指定します。ルールは動的な値として扱い、検証しません。

`fromAttr`は、コンポーネントを使う側に書かれた属性を、そのフレームワークの規則で検索します。Vueでは、`my-label`と`myLabel`は同じpropですが、`mylabel`は別のpropです。JSXでは完全一致で照合するため、`Label`と`label`は別のpropです。HTMLベースの構文では、DOMの属性名の比較と同じく、ASCIIの大文字と小文字を区別しません。`fromAttr`には、コンポーネントがpropを宣言しているとおりの綴りで名前を書いてください。

同じ属性が2つ書かれている場合、`fromAttr`はフレームワークが採用する方を使います。JSXとMDXでは、後のpropが前のpropを置き換えるため、最後の方です。VueとHTMLベースの構文では、最初の方です。JSXの`<MyButton label="a" label="b" />`は`b`になります。

属性が書かれていなくても、コンポーネントにスプレッドがある場合（`<MyButton {...props} />`）は、スプレッドがそのpropを渡している可能性があります。その場合、スプレッドを持つ要素と同じく、属性がないという報告はしません。`omitIfMissing`を指定していないときは、値が不明な属性があるものとして扱い、値は検査しません。

:::caution[実験的機能]
`fromAttr`が属性を検索する方法は**実験的**であり、将来のリリースで変更される可能性があります。
:::

#### `as.aria`

**ARIAプロパティ**をオブジェクトで指定します。現在指定できるフィールドは`name`だけです。省略可能です。

#### `as.aria.name`

**アクセシブルな名前**を論理値またはオブジェクトで指定します。コンポーネントが**明確に**名前を持つ場合は、`true`を指定します。そうでない場合は、名前の参照元になる属性名を`fromAttr`に指定します。

```jsx
const MyIcon = ({ label }) => {
  return (
    <svg role="img" aria-label={label}>
      <rect />
    </svg>
  );
};
```

```json class=config
{
  "pretenders": [
    {
      "selector": "MyIcon",
      "as": {
        "element": "svg",
        "aria": {
          "name": {
            "fromAttr": "label"
          }
        }
      }
    }
  ]
}
```

```jsx
<div>
  {/* アクセシブルな名前が「my icon name」であるものとして評価されます。 */}
  <MyIcon label="my icon name" />
</div>
```

#### `as.slots` {#pretenders/as-slots}

:::caution[実験的機能]
このプロパティは**実験的**であり、将来のリリースで変更される可能性があります。
:::

コンポーネントが子要素を受け付けるか、スロットを持つかを指定します。省略可能です。

- `null`: コンポーネントは子要素を受け付けないか、スロットを持ちません。`<img>`（void要素）としてレンダリングされるコンポーネントなどです。
- `true`: コンポーネントは子要素を受け付け、最も外側の要素がそれを包みます。
- 配列: 子要素を包む要素が最も外側の要素ではない場合に、その要素の定義を指定します。コンポーネントに渡した子要素は、最も外側の要素ではなく、この要素の子として評価されます。配列に2つ以上の定義がある場合は、子要素がどれに属するかを判別できないため、子要素は検証されません。

```jsx
// このコンポーネントは子要素を受け付けるので、slotsはtrue
const Wrapper = ({ children }) => <div>{children}</div>;

// このコンポーネントは子要素を受け付けないので、slotsはnull
const Icon = props => <img src={props.src} />;
```

```json class=config
{
  "pretenders": [
    {
      "selector": "Wrapper",
      "as": {
        "element": "div",
        "slots": true
      }
    },
    {
      "selector": "Icon",
      "as": {
        "element": "img",
        "slots": null
      }
    }
  ]
}
```

内側の要素が子要素を包む場合は、その要素を指定します。

```jsx
const Card = ({ children }) => (
  <div>
    <h2>lorem ipsum</h2>
    <p>{children}</p>
  </div>
);
```

```json class=config
{
  "pretenders": [
    {
      "selector": "Card",
      "as": {
        "element": "div",
        "slots": [{ "element": "p" }]
      }
    }
  ]
}
```

`<Card><div></div></Card>`は、`div`要素が`p`要素の中では許可されないため報告されます。

#### `as.contents` {#pretenders/as-contents}

:::caution[実験的機能]
このプロパティは**実験的**であり、将来のリリースで変更される可能性があります。
:::

最も外側の要素の中にコンポーネントがレンダリングするものを、順番に指定します。省略可能です。`slots`の配列の定義では、その要素の中にレンダリングするものを指定します。

- `{ "element": "img", "attrs": [...] }`: コンポーネントがその位置にレンダリングする要素です。次のフィールドも指定できます。
  - `contents`: その要素の中身を、同じ形式のリストで指定します。空のリストは、中身が何もないことを表します。省略した場合、中身は不明として扱われます。
  - `optional`: 条件やループの中にあり、レンダリングされないことがある要素の場合に`true`を指定します。
  - `inheritAttrs`と`omitInheritedAttrs`: [`as.inheritAttrs`](#asinheritattrs)と同じく、コンポーネントに書いた属性をその要素が持つことを表します。
  - `dynamicAttrs`: [`as.dynamicAttrs`](#pretenders/as-dynamic-attrs)と同じく、宣言していない属性をその要素が持つ可能性があることを表します。
- `{ "text": "Save" }`: コンポーネントが常にその位置にレンダリングするテキストです。
- `{ "slot": true }`: コンポーネントに渡した子要素が置かれる位置です。
- `{ "dynamic": true }`: その位置にレンダリングされるものの内容が不明な場合（式、条件分岐、別のコンポーネントなど）に指定します。必須の子要素が欠けているかどうかの検査はスキップされます。

`permitted-contents`などのコンテンツを検査するルールは、このリストを要素の子として扱います。コンポーネントに渡した子要素は、`{ "slot": true }`の位置に置かれます。リストに`{ "slot": true }`がない場合は、リストの後ろに置かれます。`contents`を省略した場合は、渡した子要素がコンテンツのすべてになります。

`slots`が配列の場合は異なります。渡した子要素は、配列のいずれかの要素の中にあります。そのため、`{ "slot": true }`を持つその要素がリストになければ、リストは無視されます。

```jsx
const Picture = () => (
  <picture>
    <img src="example.gif" alt="Example" />
  </picture>
);

const Details = ({ children }) => <details>{children}</details>;
```

```json class=config
{
  "pretenders": [
    {
      "selector": "Picture",
      "as": {
        "element": "picture",
        "slots": null,
        "contents": [
          {
            "element": "img",
            "attrs": [
              { "name": "src", "value": "example.gif" },
              { "name": "alt", "value": "Example" }
            ]
          }
        ]
      }
    },
    {
      "selector": "Details",
      "as": {
        "element": "details",
        "slots": true,
        "contents": [{ "slot": true }]
      }
    }
  ]
}
```

`<Picture />`では、コンポーネント自身が`img`要素をレンダリングするため、`img`要素の欠如は報告されません。`<Details></Details>`では、`summary`要素を用意できるのはコンポーネントを使う側だけなので、`summary`要素の欠如が報告されます。

内側の要素が子要素を包む場合は、その要素の`contents`に`{ "slot": true }`を置きます。`slots`だけの場合と違い、その要素の隣にレンダリングされるものも指定できます。

```jsx
const Card = ({ title, children }) => (
  <section>
    <h2>{title}</h2>
    <p>
      <b>Note:</b> {children}
    </p>
  </section>
);
```

```json class=config
{
  "pretenders": [
    {
      "selector": "Card",
      "as": {
        "element": "section",
        "slots": [{ "element": "p" }],
        "contents": [
          { "element": "h2", "contents": [{ "dynamic": true }] },
          {
            "element": "p",
            "contents": [{ "element": "b", "contents": [{ "text": "Note:" }] }, { "text": " " }, { "slot": true }]
          }
        ]
      }
    }
  ]
}
```

ルールは、`contents`の要素とテキストを、コンポーネントに渡した子要素と合わせて、ページの一部として扱います。

- 要素のコンテンツに含まれ、ロールとアクセシブルな名前の判定にも使われます。`slots`が`null`のコンポーネントに渡した子要素は、名前になりません。
- リストの要素のidと、スロットを包む要素のidは、コンポーネントが置かれたツリーのidとして扱われます。`no-refer-to-non-existent-id`は、そのidへの参照を報告しません。`no-duplicate-id`は、そのidも検査の対象に含め、重複をコンポーネントの位置に報告します。
- リストから判別できないことは報告されません。`contents`のない要素の中身と、`{ "dynamic": true }`の内容が該当します。たとえば、名前になりうるものがそのような項目だけのコンポーネントを、`require-accessible-name`は報告しません。
- デフォルト以外のスロットを表す項目はありません。そこに渡したもの（Vueの`<template #head>`、Astroの`slot="head"`）は、リストで内容が不明になっている位置にあるとみなされます。リストに不明な部分がない場合は、コンポーネントのどの位置にもありうるとみなされます。

JSX・MDX・Svelteでは、コンポーネントの子要素もpropsの一つなので、属性で渡すこともできます。子要素を書いていないコンポーネントに`children`属性やスプレッドがある場合（`<MyButton {...props} />`）、子要素は不明とみなされ、不足しているという報告はされません。`slots`が`null`の場合は対象外です。

コンポーネントがルートに複数の要素をレンダリングする場合は、`element`に`"#fragment"`を指定します。その場合、コンポーネント自身は要素として扱われず、親の中のその位置に`contents`が置かれます。

#### `filePath` {#pretenders/file-path}

:::caution[実験的機能]
このプロパティは**実験的**であり、将来のリリースで変更される可能性があります。
:::

コンポーネントを宣言しているファイルを`<path>:<line>:<column>`の形式で指定します。手で書く場合は`:<line>:<column>`を省略できます。省略可能です。

プリテンダーと要素は、[`selector`](#selector)だけで対応づけられます。同じセレクタのエントリが複数ある場合は、`filePath`を使って1つに絞り込みます。使われるのは、検査対象のファイルがその名前でインポートしているファイルか、[`globalComponents`](#pretenders/global-components)でその名前に登録されているファイルを`filePath`に指定したエントリです。`filePath`のないエントリは、この方法では区別できません。

`const Icon = …`のように、検査対象のファイル自身が宣言している名前には、`filePath`のあるエントリは適用されません（[`scan`](#pretenders/scan)を参照してください）。セレクタに一致するすべての要素に適用するには、`filePath`を省略してください。

スキャン（`scan`、`auto`）では、この値が自動で設定されます。手で書く相対パスの基準は、[パスの解決](#resolving-specified-paths)を参照してください。

`filePath`のあるエントリを、検査対象のファイルがインポートしているファイルと照合するには、`@markuplint/pretenders`が必要です。手で書いたエントリも、スキャンで生成されたエントリも、`files`や`imports`のデータ（`npx @markuplint/pretenders`が出力するデータ）のエントリも同じです。`markuplint`をインストールしても、このパッケージはインストールされません。[`scan`](#pretenders/scan)の手順でインストールしてください。インストールしていない場合、Markuplintはその旨のメッセージを出力して失敗します。

`npx @markuplint/pretenders`が出力したデータをコミットしている場合は、パッケージを更新したあとに、もう一度コマンドを実行してください。データに含まれるのは、出力したリリースのスキャナーが解析できた内容です。ルールは、それをコンポーネントのレンダリング結果として扱います。`.astro`のコンポーネントのテキストと名前は、Astro 7のコンパイラーに合わせて扱います。タグに隣接する改行はテキストにならず、変数のメンバー（`<motion.div>`）はコンポーネントです。

#### `scan` {#pretenders/scan}

:::caution[実験的機能]
このプロパティは**実験的**であり、将来のリリースで変更される可能性があります。
:::

`pretenders`の**オブジェクト形式**では、`scan`フィールドで**動的コンポーネントスキャン**を有効にできます。Markuplintがコンポーネントのファイルをスキャンしてプリテンダーを生成するため、すべてのコンポーネントを手で列挙する必要はありません。

スキャンには`@markuplint/pretenders`が必要です。`markuplint`をインストールしても、このパッケージはインストールされません。プロジェクトに追加してください。Vue、Svelte、Astroのファイルをスキャンするには、その言語のパーサーパッケージ（`@markuplint/vue-parser`、`@markuplint/svelte-parser`、`@markuplint/astro-parser`）も必要です。`@markuplint/pretenders`がない場合、Markuplintはインストール方法を示すメッセージを出力して失敗します。このパッケージは[ネイティブコード](/docs/guides/faq#the-jsx-parser-cannot-load-its-native-code)で動作します。macOS・Windows・Linuxでは、ネイティブコードも一緒にインストールされます。

```shell npm2yarn
npm install -D @markuplint/pretenders
```

スキャナーは、ファイルの拡張子によって決まります。

- `.js`、`.jsx`、`.ts`、`.tsx` → JSXスキャナー
- `.vue`、`.svelte`、`.astro` → テンプレートスキャナー

コンポーネントの名前は、宣言の名前（`export const Button = …`、`function Button() {…}`）になります。

コンポーネント自体に名前がない場合は、ファイル名をPascalCaseにした名前になります。たとえば、`button-group.tsx`は`ButtonGroup`です。`index`ファイルではディレクトリ名を使います（`Card/index.tsx`は`Card`）。対象は、Vue・Svelte・Astroのファイルと、JSX/TSXの名前のないデフォルトエクスポートです（`export default () => …`、`export default function () {…}`、`export default memo(() => …)`）。

ファイル名がJavaScriptの識別子にならない場合（`[id].vue`、`+page.svelte`、`404.tsx`、`Button.client.vue`）は、名前が付きません。プリテンダーが生成されるのは、ほかのファイルが付けた名前がある場合だけです。[`auto`](#pretenders/auto-names)ではインポートの名前、[`globalComponents`](#pretenders/global-components)では登録した名前を使います。

Reactのクラスコンポーネントも、次の両方を満たせばスキャンの対象です。

- `Component`または`PureComponent`を継承している。`React.Component`でもかまいません。型引数の有無は問いません。
- インスタンスの`render`（メソッド、または関数を持つプロパティ）を持っている。

このクラスは、`render`が返す要素のプリテンダーになります。`this.props.x`と`const { x } = this.props`は、propsとして扱われます。ただし、`children`は常にコンテンツとして扱われ、propにはなりません。

基底クラスは名前だけで判定されます。`Component`のインポート元は確認されません。それ以外の名前を継承するクラス（プロジェクト独自の基底クラス、`Preact.Component`、`import { Component as C }`）は、スキャンの対象外です。

検査対象のファイルの中のタグは、そのファイルが同じ名前でインポートしているコンポーネントとして扱われます。その名前が何なのかがファイルからわからない場合は、コンポーネントの名前だけで判定されます。

`const Icon = …`やprops（Vueでは`<script setup>`のprops）、Vueの`components: { Icon: … }`のように、ファイル自身がその名前を宣言している場合、同じ名前というだけの別ファイルのコンポーネントとしては扱われません。代わりに、次のいずれかになります。

- 同じJSX/TSXファイルのコンポーネントがスキャンされていれば、そのコンポーネント。
- 値をたどって行き着くコンポーネント。`ui.Icon`や`require('./Icon.vue').default`のような値をたどります。Vueの`components`では、`() => import('./Icon.vue')`もたどります。
- それ以外の値の場合は、不明。そのタグにプリテンダーは適用されません。

`components: { ...all }`のように`components`の名前を読み取れない場合は、コンポーネントの名前だけで判定されます。

```json class=config
{
  "pretenders": {
    "scan": [
      {
        "files": "./src/components/**/*.tsx"
      },
      {
        "files": "./src/components/**/*.vue",
        "ignoreComponentNames": ["BaseLayout"]
      }
    ]
  }
}
```

##### `scan[].files`

スキャンするコンポーネントファイルのglobパターン（またはその配列）を指定します。必須です。
相対パスのパターンは、設定ファイルのあるディレクトリが基準となります（例外は[パスの解決](#resolving-specified-paths)を参照）。

一致したJS/TSファイルがインポートするJS/TSファイルもスキャンします。相対パス、ワークスペースのパッケージ名、[パスのエイリアス](#pretenders/path-aliases)によるインポートが対象です。

##### `scan[].ignoreComponentNames`

スキャン結果から除外するコンポーネント名の配列を指定します。ファイル名から付けられた名前も対象です。省略可能です。

#### `data`（オブジェクト形式） {#pretenders/data}

オブジェクト形式では、プリテンダーの定義を`data`フィールドに書きます。

```json class=config
{
  "pretenders": {
    "data": [
      {
        "selector": "MyComponent",
        "as": "div"
      }
    ],
    "scan": [
      {
        "files": "./src/components/**/*.vue"
      }
    ]
  }
}
```

#### `auto`（オブジェクト形式） {#pretenders/auto}

:::caution[実験的機能]
このプロパティは**実験的**であり、将来のリリースで変更される可能性があります。
:::

オブジェクト形式で`auto: true`を指定すると、検査対象のファイルのインポートグラフをスキャンしてプリテンダーを解決します。`data`や`scan`を設定する必要はありません。[`scan`](#pretenders/scan)と同じく、`@markuplint/pretenders`が必要です。

```json class=config
{
  "pretenders": {
    "auto": true
  }
}
```

検査対象のファイルから最大8段までインポートをたどります。次のものも、インポートと同じようにたどります。

- JS/TSファイルの再エクスポート（`export ... from`）。検査対象のファイル自身がMDXの場合は、そのファイルの再エクスポートも含みます。そのため、バレルファイル経由でインポートしたコンポーネントも検出されます。バレルファイルの経由も1段に含めます。
- 文字列リテラルを指定した動的な`import()`（Reactの`lazy(() => import('./Item'))`など）。変数や、埋め込みのあるテンプレートリテラルを指定したものはたどりません。

段数の上限は、オブジェクト形式の`depth`で変更できます。`0`を指定すると、検査対象のファイル自身だけが対象になります。`extends`で設定をマージする場合は、後の設定の`auto`が前の設定の`auto`を丸ごと置き換えます。そのため、`{}`を指定すると上限は8に戻ります。

```json class=config
{
  "pretenders": {
    "auto": { "depth": 3 }
  }
}
```

`scan`は、設定したファイルを一度だけスキャンします。`auto`は検査対象のファイルごとに実行され、そのファイルが直接または間接的にインポートしているコンポーネントだけを対象とします。そのため、無関係なファイルにある同名のコンポーネントは衝突しません。次の点に注意してください。

- ウォッチモードやエディタでは、`auto`・`scan`・`globalComponents`が読み込んだファイルも、設定ファイルと一緒に監視されます。インポート先を決める`tsconfig.json`（または`jsconfig.json`）とViteの設定ファイルも監視されます。どれかを編集すると、それを使っているファイルが再検査されます。
- 監視されないファイルの変更は、設定を変更するまで反映されません。該当するのは、まだ存在しないコンポーネントファイルと`globalComponents`のファイル（globに新しく一致するファイルと、削除後に復元されるファイルを含みます）、まだ存在しない、より近い`tsconfig.json`・`jsconfig.json`・Viteの設定ファイル、`node_modules`のファイル、`files`と`imports`のファイルです。
- 検査対象のファイル自身でインポートを追加・削除・変更した場合は、次にそのファイルを検査するときに反映されます。
- `auto`は、`pretenders`の**オブジェクト形式**でだけ指定できます。配列形式では指定できません。

##### パスのエイリアス {#pretenders/path-aliases}

`auto`と`scan`は、次のエイリアスを使ったインポートもたどります。プリテンダーの`filePath`をもとに、インポートがどのコンポーネントを指すかを見分けるときにも使います。

- 最も近い`tsconfig.json`または`jsconfig.json`の`paths`と`baseUrl`
- 最も近いViteの設定ファイル（`vite.config.js`・`.mjs`・`.ts`・`.cjs`・`.mts`・`.cts`）の`resolve.alias`

両方に該当するエイリアスがある場合は、より近いディレクトリの設定を先に使います。同じディレクトリにある場合は、Viteの設定が先です。ファイルが見つからなければ、もう一方を使います。エイリアスの値やインポートのパスが`/`で始まる場合は、まずViteの`root`から探します。

Viteの設定ファイルは読み取るだけで、実行はしません。`fileURLToPath(new URL('./src', import.meta.url))`、`path.resolve(__dirname, 'src')`、`'/src'`のように、設定ファイルの中だけで値が決まるエイリアスを使えます。次のエイリアスはたどれません。エラーにはなりません。値だけがわからない場合、同じ名前のパッケージがインストールされていても、そのパッケージには解決されません。

- 値が、ほかのファイル、環境変数、関数の引数から決まる
- `.map()`や`.replace()`など、Markuplintがたどらない方法で値を作っている
- 条件によって設定が切り替わり、値がひとつに決まらない
- エイリアスのオブジェクトを、作成後に書き換えている
- プラグインが追加している、または`customResolver`がある

このようなエイリアスは、`tsconfig.json`または`jsconfig.json`の`paths`にも宣言してください。ほかのバンドラー、`vitest.config.*`、フレームワークの設定ファイル（`astro.config.*`や`nuxt.config.*`など）、別の名前にしたViteの設定ファイルのエイリアスも読み取らないため、同じように宣言してください。

##### コンポーネントの名前 {#pretenders/auto-names}

`auto`では、検査対象のファイルの中での名前がコンポーネントの名前になります。次の場合は、宣言の名前と異なることがあります。

- 名前付きインポートの名前を変えた場合（`import { Named as A }`）
- デフォルトインポートに任意の名前を付けた場合（`import B from './DefNamed'`）
- バレルファイルが名前を変えて再エクスポートした場合

`scan`には検査対象のファイルがないため、宣言の名前を使います（名前のないコンポーネントは[`scan`](#pretenders/scan)を参照してください）。

小文字で始まる名前（`import myButton from './Foo'`）には、名前空間を除いて、プリテンダーは生成されません。JSX・MDX・Svelte・Astroでは、小文字で始まるタグは変数への参照ではなく、HTML要素です。その名前でプリテンダーを生成すると、`<myButton>`がコンポーネントとして扱われてしまいます。Vueでは、ケバブケースのタグは、PascalCaseでインポートしたコンポーネントに解決されます。PascalCaseが推奨されているため、小文字の名前はVueでも対象外です。

Svelteの`{#each list as Item}`の変数や関数の引数のように、ファイルの一部でコンポーネントと同じ名前を宣言すると、その範囲の外にあるタグも含めて、その名前のタグにはプリテンダーが生成されません。これは未対応です（[#5679](https://github.com/markuplint/markuplint/issues/5679)）。変数には別の名前を付けてください。

名前は、最大7段の再エクスポート（`export { X } from`、`export * from`、`export * as X from`）をたどって解決されます。この場合、コンポーネントを宣言しているファイルは8番目のファイルです。それより先にある名前は解決されません。この上限は固定で、`depth`とは別です。

##### 名前空間インポート {#pretenders/auto-namespaces}

名前空間では、エクスポートしているコンポーネントごとに、メンバーのタグ（`<UI.Button>`、入れ子の名前空間なら`<UI.Sub.Button>`）のプリテンダーが生成されます。対象は次のとおりです。

- 名前空間インポート（`import * as UI`）
- モジュール全体を代入した変数（`const UI = await import('./ui')`）
- モジュールがエクスポートする名前空間（`export * as UI from`、または`import * as UI from './ui'; export { UI }`）

セレクタでは`.`がクラスの始まりを表すため、セレクタは`UI\.Button`になります。ドットを含むタグは、先頭が大文字でも小文字でもコンポーネントです。そのため、名前空間の名前は小文字で始まっていてもかまいません。

`default`もメンバーです。デフォルトエクスポートを持つモジュールでは`<UI.default>`になります。`export *`は`default`を引き継ぎません。Svelte・Vue・Astroのファイルの名前空間（`import * as m from './Item.svelte'`）が持つのは、そのファイルのコンポーネントだけです。タグは`<m.default>`になります。

##### 動的インポート {#pretenders/auto-dynamic-imports}

`import()`で読み込むコンポーネントは、同じエクスポートを静的にインポートした場合と同じように、読み込み元のファイルに対応づけられます。名前には、コンポーネントを代入した変数の名前を使います。コンポーネント名として使える名前であれば、何でもかまいません。変数への代入のしかたは次のとおりです。

- ローダー（`lazy()`・`defineAsyncComponent()`・`dynamic()`・`loadable()`・`Loadable()`）の結果を代入する。ローダー関数が名前付きエクスポートを返す場合を除き、デフォルトエクスポートに対応づけられます。Vueの`components`のキーも変数と同じように扱われます。`memo(lazy(...))`のように、別の呼び出しを経由してもかまいません。
- `await`した`import()`から代入する（`const { Item } = await import('./Item')`）。
- `.then`のコールバックで代入する（`let Item; import('./Item').then(m => { Item = m.default })`）。代入は、コールバックのただ1つの文か、アロー関数の式でなければなりません。`Item = m`は、モジュール全体を名前空間として代入します。
- Svelteのテンプレートの`{#await}`ブロックで受け取る。`{#await import('./Item.svelte') then { default: Item }}`と`const { default: Item } = await import('./Item.svelte')`は同じです。`then m`は`const m = await import('./Item.svelte')`と同じで、モジュール全体を受け取ります。

ローダーを使わず、インポートのメンバーや`require()`の結果を変数に代入した場合も対応づけられます（`const Item = ui.Item`、`const Item = require('./Item.vue').default`）。Vueの`components`では、コンポーネントを読み込む関数も同じです（`components: { Item: () => import('./Item.vue') }`）。

`.then`のコールバックで代入する変数は、次の条件をすべて満たす必要があります。

- 初期値がないか、初期値が`null`・`undefined`・`$state()`・`$state.raw()`のいずれかである。`$state()`と`$state.raw()`の引数は、なし・`null`・`undefined`のいずれかに限ります。
- エクスポートされていない（`export let Item`、`export { Item }`、`export default Item`）。
- ほかの場所で書き込まれていない。解析の対象はスクリプトだけなので、`bind:this={Item}`のようなテンプレートでの書き込みは検出されません。

次のものからは、コンポーネントの名前は付きません。

- ローダーでも`require()`でもない呼び出し。`useMemo(() => import('./Item'), [])`や、プロジェクト独自のヘルパー（`lazyWithRetry`など）が該当します。名前で対応づけるには、上記のローダーか、`await`した`import()`を使ってください。
- 型の位置のインポート（`typeof import('./Item')`）。何も読み込まないため、たどりません。

ファイルがローダーの呼び出しをエクスポートしている場合は、読み込み先のモジュールのコンポーネントに解決されます（`export default lazy(() => import('./b/Item'))`、`export const Slow = lazy(...)`）。別のファイルがどの名前でインポートしても同じです。

##### ローダー {#pretenders/auto-loaders}

ローダーは名前だけで判定されます。`x.lazy(...)`もローダーとみなされ、インポート元のモジュールは確認されません。そのため、ほかのライブラリの`lazy`や`dynamic`という名前の関数も、ローダーとみなされます。次の呼び出し方にも対応しています。

- メンバーとして呼び出す（`React.lazy()`）。
- インポート時に付けた別名で呼び出す（`import { lazy as l } from 'react'`）。`next/dynamic`と`@loadable/component`のデフォルトインポートは、どの名前でもかまいません。
- 代入で付けた別名で呼び出す（`const l = React.lazy`、`const { lazy: l } = React`、`const d = require('next/dynamic')`）。

名前が何を指すかは、呼び出しを囲む最も近い宣言で決まります。ローダーと同じ名前でも、別のものを保持する関数・引数・変数（`function dynamic(...) {}`など）は、ローダーとみなされません。宣言がファイルの直下にあっても、関数の中にあっても同じです。

ローダーに渡す関数は、次のように書くこともできます。

- `import()`を第1引数に取る呼び出しを経由する（`lazy(() => delayForDemo(import('./Item')))`）。
- 1つのエクスポートを返す（`.then(m => m.Item)`、`.then(({ Item }) => ({ default: Item }))`）。`.then(m => m)`はデフォルトエクスポートです。第2引数に拒否ハンドラーがある`.then`からは、名前が付きません。
- 最初の文でモジュールを変数に代入し、2番目の文で返す（`async () => { const m = await import('./Item'); return m; }`）。
- 名前を付けて宣言し、その名前をローダーに渡す（`const load = () => import('./Item'); const Foo = lazy(load);`、`function load() { return import('./Item'); }`、`{ loader: load }`）。コンポーネントには、呼び出しの結果を代入した変数それぞれの名前が付きます。同じ関数を渡す呼び出しが2つあれば、名前も2つです。宣言のあとで値を代入した名前（`let load; load = () => import('./Item')`、または`let load = …; load = …`）はたどりません。

##### VueとMDXのスクリプト {#pretenders/auto-scripts}

Vueのファイルで`lang="tsx"`または`lang="jsx"`を指定したスクリプトは、`.tsx`ファイルとして解析されます。そのため、JSXを含んでいてもインポートが検出されます。

MDXファイルの`import`文と`export`文は、MDXと同じように、ファイルのどこにあっても検出されます。フロントマターのあと、複数行に分けた書き方、見出しのあとも対象です。コードブロックや段落の中の行は、対象になりません。

##### 解決できないコンポーネント {#pretenders/auto-unresolved}

`node_modules`にあるコンポーネント（`Tabs.Root`など）や、`depth`の上限より先にあるコンポーネントは解決できません。何をレンダリングするかも判別できません。それを包むコンポーネントは、同じ名前のHTML要素としてではなく、直接書かれたコンポーネントと同じように扱われます。これは、大文字で始まる名前と`.`を含む名前のすべてに適用されます。手で書いた`as`も同じです。HTML要素の名前は小文字で書いてください。

##### 優先順位 {#pretenders/auto-precedence}

同じセレクタに対しては、`files`・`imports`・`data`・`scan`のプリテンダーが先に解決されるため、`auto`よりも優先されます。[`globalComponents`](#pretenders/global-components)のプリテンダーは最後です。

[`filePath`](#pretenders/file-path)のあるエントリ（スキャンで生成されたものと、`filePath`を手で書いたもの）は、この順番では決まりません。検査対象のファイルがその名前でインポートしているファイルか、`globalComponents`でその名前に登録されているファイルのエントリを使います。

#### `globalComponents`（オブジェクト形式） {#pretenders/global-components}

:::caution[実験的機能]
このプロパティは**実験的**であり、将来のリリースで変更される可能性があります。
:::

Vueで[グローバルに登録](https://ja.vuejs.org/guide/components/registration.html#global-registration)したコンポーネントは、アプリのどのテンプレートでも、インポートせずに使えます。検査対象のファイルには手がかりがないため、`auto`では見つかりません。`globalComponents`フィールドに、コンポーネントを登録しているファイルを指定してください。

```json class=config
{
  "pretenders": {
    "auto": true,
    "globalComponents": "./src/main.ts"
  }
}
```

```ts title="src/main.ts"
import { createApp, defineAsyncComponent } from 'vue';
import App from './App.vue';
import Item from './components/Item.vue';

createApp(App)
  .component('Item', Item)
  .component(
    'BaseDialog',
    defineAsyncComponent(() => import('./components/BaseDialog.vue')),
  )
  .mount('#app');
```

パスかglobパターン、またはその配列を指定します。相対パスは、設定ファイルのあるディレクトリが基準となります（例外は[パスの解決](#resolving-specified-paths)を参照）。`extends`で設定をマージする場合は、両方の設定のファイルを使います。パスに一致するファイルがない場合、グローバルコンポーネントは見つかりませんが、エラーや警告は出ません。

読み取るのは、JavaScriptとTypeScriptのファイル（`.js`・`.ts`・`.jsx`・`.tsx`・`.d.ts`など）だけです。`.vue`ファイルの中の登録は読み取りません。

`globalComponents`は、`auto`や`scan`と一緒でも、単独でも使えます。[`scan`](#pretenders/scan)と同じく`@markuplint/pretenders`が必要です。`@markuplint/vue-parser`も必要です。対象は`.vue`ファイルだけです。

##### ツールが自動でインポートするコンポーネント {#pretenders/global-components-types}

コンポーネントを自動でインポートするツールには、型チェックのための宣言ファイルを出力するものがあります。その場合は、宣言ファイルを指定してください。

| ツール                                                                         | ファイル                                                       |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| [unplugin-vue-components](https://github.com/unplugin/unplugin-vue-components) | `./components.d.ts`                                            |
| [Nuxt](https://nuxt.com/docs/4.x/directory-structure/app/components)           | `./.nuxt/types/components.d.ts`または`./.nuxt/components.d.ts` |

ファイルの中の`GlobalComponents`インターフェイスを読み取ります。Nuxtでは、どちらのファイルにこのインターフェイスがあるかがバージョンで異なります。配列で両方を指定してもかまいません。

ファイルをコミットしていない場合は、`nuxt prepare`などで生成してからMarkuplintを実行してください。ファイルがない場合、コンポーネントは見つかりませんが、エラーや警告は出ません。

##### 読み取れる書き方 {#pretenders/global-components-limits}

Markuplintはファイルを読み取るだけで、実行はしません。次の登録を読み取ります。

- 名前とコンポーネントを渡す`component`の呼び出し（`app.component('Item', Item)`、`Vue.component('item', Item)`など）。名前は、文字列か、文字列を保持する定数です。
- インポートしたコンポーネントと、`defineAsyncComponent(() => import('./Item.vue'))`・`() => import('./Item.vue')`・`require('./Item.vue')`で読み込むコンポーネント。それを保持する定数でもかまいません。
- `GlobalComponents`インターフェイスのメンバーのうち、型が`typeof import('./Item.vue')['default']`のように書かれているもの。

次の登録は無視します。

- 名前やコンポーネントが、実行するまで決まらないもの。`import.meta.glob()`の結果を使うループなどが該当します。
- 呼び出しの中に直接書いたコンポーネント（`app.component('Item', { template: '…' })`）。
- `defineAsyncComponent`以外の関数を通したコンポーネント（`app.component('Item', markRaw(Item))`）。

同じ名前で異なる2つのコンポーネントを登録している場合は、どちらなのか判別できないため、不明なコンポーネントとして扱います。

指定したファイルに書かれた登録だけを使います。別のファイルのプラグインが登録している場合は、そのファイルを指定してください。

##### タグとコンポーネントの対応 {#pretenders/global-components-names}

Vueと同じく、検査対象のファイル自身がインポートまたは登録した同名のコンポーネントが優先されます。`<script setup>`の`const Item = …`のように、自分で宣言したものも同じです。登録しているコンポーネントを読み取れない場合（`components: { ...all }`や、`{ ...base }`のように別ファイルのオプションを含む場合）、そのファイルではグローバルコンポーネントを使いません。

ミックスインや`extends`のコンポーネントが登録するコンポーネントは、同じファイルに書かれている場合だけ読み取ります。インポートしたミックスインがグローバルコンポーネントと同じ名前のコンポーネントを登録していると、Markuplintはそのタグをグローバルコンポーネントとみなします。

`BaseItem`という名前で登録したコンポーネントは、`<BaseItem>`とも`<base-item>`とも書けます。`base-item`という名前で登録したコンポーネントは、`<base-item>`とだけ書けます。

パッケージのコンポーネントをグローバルに登録している場合、プロジェクトにある同名のコンポーネントは使われません。

#### インターフェイス {#pretenders/interface}

```ts
interface Config {
  pretenders?:
    | Pretender[]
    | {
        data?: Pretender[];
        files?: string[]; // @experimental
        imports?: string[]; // @experimental
        scan?: PretenderScanConfig[]; // @experimental
        auto?: boolean | { depth?: number }; // @experimental
        globalComponents?: string | string[]; // @experimental
      };
}

type Pretender = {
  selector: string;
  as: string | OriginalNode;
  filePath?: string; // @experimental
};

type OriginalNode = {
  element: string;
  slots?: null | true | Slot[]; // @experimental
  contents?: Content[]; // @experimental
  namespace?: 'html' | 'svg' | 'math';

  inheritAttrs?: boolean;
  omitInheritedAttrs?: string[];
  dynamicAttrs?: boolean; // @experimental
  elementFromAttr?: string;
  attrs?: {
    name: string;
    value?:
      | string
      | {
          fromAttr: string;
          omitIfMissing?: true;
        }
      | {
          expression: string;
        }
      | {
          dynamic: true;
        };
  }[];

  aria?: {
    name?:
      | boolean
      | {
          fromAttr: string;
        };
  };
};

type Slot = Omit<OriginalNode, 'slots' | 'elementFromAttr' | 'omitInheritedAttrs'>; // @experimental

type Content = // @experimental
  | {
      element: string;
      contents?: Content[];
      optional?: boolean;
      attrs?: OriginalNode['attrs'];
      inheritAttrs?: boolean;
      omitInheritedAttrs?: string[];
      dynamicAttrs?: boolean;
    }
  | { text: string }
  | { slot: true }
  | { dynamic: true };

type PretenderScanConfig = {
  files: string | string[];
  ignoreComponentNames?: string[];
};
```

### `overrideMode`

[`overrides`](#overrides)の設定で元の設定を置き換えるか、元の設定にマージするかを選びます。

#### `reset`

`overrides`の設定は新しい設定として扱われ、既存の設定は無視されます。特定のファイルやディレクトリに、まったく別のルールを適用したいときに使います。**`overrides`に指定した設定だけが使われます。**

#### `merge`

`overrides`の設定が既存の設定にマージされます。`overrides`に書いたルールは、既存のルールに追加されるか、既存のルールを上書きします。それ以外の設定は維持されます。既存の設定の一部だけを変更するときや、設定を追加するときに使います。

:::note[デフォルト値と推奨]

デフォルトは、後方互換性のために`reset`です。変更しない限り、対象のファイルでは`overrides`が既存の設定を完全に置き換えます。

既存のルールと新しいルールを組み合わせたい場合（こちらの方が一般的です）は、`overrideMode`に`merge`を明示的に指定してください。

:::

#### インターフェイス {#overridemode/interface}

```ts
interface Config {
  overrideMode?: 'reset' | 'merge';
}
```

### `overrides`

古いコードのディレクトリだけルールを緩めるなど、ディレクトリやファイルごとに別のルールを適用するときに使います。

キーに**globパターン**を指定すると、一致するファイルの設定を上書きできます。パターンは[minimatch](https://www.npmjs.com/package/minimatch)で評価されます。
名前に`[`があるディレクトリは、[`excludeFiles`](#excludefiles)と同じように書きます（`./app/[[]id]/**/*`）。`excludeFiles`と違い、`{b,c}`は`b`または`c`を表します。その名前のディレクトリを指定するときは、`{`を任意の1文字を表す`?`にします（`./app/?b,c}/**/*`）。

```json class=config
{
  "rules": {
    "any-rule": true
  },
  "overrides": {
    "./path/to/**/*": {
      "rules": {
        "any-rule": false
      }
    }
  }
}
```

次のプロパティを上書きできます。

- [`plugins`](#plugins)
- [`parser`](#parser)
- [`parserOptions`](#parseroptions)
- [`specs`](#specs)
- [`excludeFiles`](#excludefiles)
- [`rules`](#rules)
- [`nodeRules`](#noderules)
- [`childNodeRules`](#childnoderules)
- [`pretenders`](#pretenders)

これらの値に含まれる相対パスは、`overrides`を書いた設定ファイルのあるディレクトリが基準となります（[パスの解決](#resolving-specified-paths)を参照）。

#### 同じファイルに複数のglobが一致する場合 {#when-more-than-one-glob-matches-the-same-file}

エントリは書いた順に評価されます。一致したエントリは、直前までの結果に対して順に適用されます。デフォルトの[`overrideMode`](#overridemode)（`reset`）では、**最後に一致したエントリが、それまでに一致したエントリをすべて置き換えます**。元の設定も置き換えられます。

```json class=config
{
  "rules": {
    "any-rule": true,
    "another-rule": true
  },
  "overrides": {
    "./src/**/*": {
      "rules": { "any-rule": false }
    },
    "./src/legacy/**/*": {
      "rules": { "another-rule": false }
    }
  }
}
```

`./src/legacy/`のファイルは、両方のエントリに一致します。`reset`モードでは、2番目のエントリの`{ "rules": { "another-rule": false } }`が設定のすべてになります。最初のエントリの`any-rule: false`は、元の設定と一緒に破棄されます。もう一方のエントリを優先するには、エントリの順序を入れ替えます。両方を組み合わせるには、[`overrideMode`](#overridemode)を`merge`にします。

どの`overrides`のエントリがどの順に一致したかを確認するには、対象のファイルに`markuplint --show-config=details`を実行し、出力の`appliedOverrides`を参照してください。

#### インターフェイス {#overrides/interface}

```ts
interface Config {
  overrides?: {
    [path: string]: Omit<Config, 'extends' | 'overrideMode' | 'overrides'>;
  };
}
```
