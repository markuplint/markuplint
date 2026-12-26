# プロパティを設定する

## クイックリファレンス

ほとんどのプロジェクトでは、いくつかのプロパティだけで十分です。やりたいことに応じて使うプロパティを選んでください:

| やりたいこと                           | プロパティ                                                       |
| -------------------------------------- | ---------------------------------------------------------------- |
| プリセットを使う                       | [`extends`](#extends)                                            |
| ルールを有効化・カスタマイズする       | [`rules`](#rules)                                                |
| フレームワーク（React、Vueなど）で使う | [`parser`](#parser) + [`specs`](#specs)                          |
| 特定の要素にルールを適用する           | [`nodeRules`](#noderules) or [`childNodeRules`](#childnoderules) |
| カスタムコンポーネントを検証する       | [`pretenders`](#pretenders)                                      |
| ファイルをリント対象から除外する       | [`excludeFiles`](#excludefiles)                                  |
| ディレクトリごとに設定を上書きする     | [`overrides`](#overrides)                                        |

## すべてのプロパティ

```json class=config
{
  "extends": [],
  "plugins": {},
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

`.`または`..`のセグメントで始まる相対パスと絶対パスは、常にパスとして解決し、パッケージとしてのインポートは試みません。一致するものを除外する`!`で始まる値も同様です。それ以外の値は、まずパッケージとしてインポートします。パッケージが存在しないなど、失敗した場合は、**文字列を単なるパスとして解決します**。相対パスは、設定ファイルのあるディレクトリが基準となります。

[`overrides`](#overrides)の値の中にあるこれらのプロパティ、[`pretenders`](#pretenders)の`files`と[`scan`の`files`](#pretenders/scan)、[`pretenders.data`](#pretenders/data)の各要素の`filePath`も同じです。基準は、それらを宣言した設定ファイルのあるディレクトリで、ほかの設定ファイルが`extends`で読み込む場合も変わりません。ファイルを持たない設定（APIの`config`オプションと`defaultConfig`オプション）には基準となるディレクトリがないため、作業ディレクトリが基準となります。

## 各プロパティの詳細

### `extends`

他の設定ファイルへの[パス](#resolving-specified-paths)を指定した場合、その設定をマージします。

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

`markuplint:`というプレフィックスがついた名前は、Markuplintから提供された[**preset**](/docs/guides/presets)を読み込みます。

```json class=config
{
  "extends": ["markuplint:recommended"]
}
```

`plugin:`というプレフィックスがついた名前は、プラグインから提供された設定を読み込みます。スラッシュの前はプラグインがもつ名前空間です。スラッシュの後ろは、そのプラグイン固有の設定名です。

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

任意のプラグインを読み込むことができます。パッケージ名または[パス](#resolving-specified-paths)を指定します。プラグインが設定をもつ場合は`settings`に指定できます。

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

キーに正規表現を、値に[パーサ](/docs/guides/beyond-html#supported-syntaxes)のファイル[パス](#resolving-specified-paths)またはパッケージ名を指定します。正規表現は、対象ファイルにマッチするものを指定します（例は拡張子を示しています）。`/regex/flags`の形のキーでは、フラグ`d`・`g`・`i`・`m`・`s`・`u`・`v`・`y`を指定できます。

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

```json class=config
{
  "parserOptions": {
    "ignoreFrontMatter": true,
    "authoredElementName": ["AuthoredElement"]
  }
}
```

#### `ignoreFrontMatter`

`true`を設定すると、パーサはソースコードの[Front Matter](https://jekyllrb.com/docs/front-matter/)フォーマット部分を無視します。デフォルトは`false`です。そのときHTMLのフロントマターはテキストとして読まれるので、DOCTYPEや`<head>`など、テキストの後ろに置けないものをルールが報告します。

```html
---
prop: value
---

<html>
  ...
</html>
```

#### `authoredElementName`

**React**や**Vue**などを使っている場合、Markuplintのパーサーはコンポーネントに小文字の名前を付けると、ネイティブのHTML要素として検出します。ほとんどの場合、コンポーネントは大文字から命名する必要がありますが、パーサプラグインごとに特定のパターンがあります（例：Vue: [Built-in Special Elements](https://vuejs.org/api/built-in-special-elements.html)）。もし、異なる命名パターンが必要な場合は、`authoredElementName`オプションを指定することで解決できます。デフォルトは`undefined`です。

指定したパターンはパーサ自身のパターンに**追加されるのではなく、置き換わります**。たとえば`["custom"]`を指定すると、パーサが自身のパターンでコンポーネントとみなしていたタグ（Vueの`<FooBar>`など）は、指定したパターンにも一致しない限り、コンポーネントではなくなります。文字列は名前として扱い、タグ名全体に一致します（`"custom"`は`<custom>`に一致し、`<my-custom>`には一致しません）。正規表現リテラルの形式の文字列（`"/^My/"`。フラグは`d`・`g`・`i`・`m`・`s`・`u`・`v`・`y`で、この形式を受け付ける設定ではどこでも同じように読みます）はその正規表現として扱います。JavaScriptの設定ファイルでは、`RegExp`や関数も指定できます。以前は、文字列をタグ名の一部に一致する正規表現として扱っていました。そのつもりで`"^My"`と書いていた場合は、`"/^My/"`と書き直してください。

JSXとMDXでは、JSXコンパイラの判定どおり、小文字のASCII文字で始まる名前か、`-`を含む名前でなければコンポーネントです。`.`を含む名前はメンバー式です。`<$Ui>`・`<_Ui>`・`<Éa>`・`<Tabs.Root>`はコンポーネントです。`-`を含む名前は組み込み要素の名前です。`<Foo-bar>`はHTML要素、`<my-widget.v2>`はカスタム要素で、以前のバージョンはどちらもコンポーネントとみなしていました。以前の判定を保ちたい場合は、パーサーの規則を置き換える`authoredElementName`に、以前の規則を指定してください。`["/^[A-Z]|\\./"]`は、大文字で始まる名前と`.`を含む名前をコンポーネントとみなします。

```json class=config
{
  "parserOptions": {
    "authoredElementName": ["custom", "mine"]
  }
}
```

```html
<template>
  <custom><!-- 指定がない場合はネイティブのHTML要素として検出されます。 --></custom>
  <mine><!-- 指定がない場合はネイティブのHTML要素として検出されます。 --></mine>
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

キーに正規表現を、値に[**スペック**](/docs/guides/beyond-html#supported-syntaxes)ファイルの[パス](#resolving-specified-paths)またはパッケージ名を指定します。正規表現は、対象ファイルにマッチするものを指定します（例は拡張子を示しています）。`/regex/flags`の形のキーでは、フラグ`d`・`g`・`i`・`m`・`s`・`u`・`v`・`y`を指定できます。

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
<summary><code>v1.x</code>まで非推奨の構文</summary>

配列または文字列で指定可能ですが、**非推奨**です。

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

必要であれば、ファイルを除外できます。値は**設定ファイルからの相対パスか絶対パス**が必要です。パスはglob形式も可能です。否定を表す`!`シンボルを使うこともできます。後から指定したものが優先されます。パターンは[`.gitignore`の仕様](https://git-scm.com/docs/gitignore)に従って動作します。（[node-ignore](https://github.com/kaelzhang/node-ignore)を用いて解決されます）

```json class=config
{
  "excludeFiles": ["./ignore.html", "./ignore/*.html", "!./ignore/no-ignore.html"]
}
```

#### インターフェイス {#excludefiles/interface}

```ts
interface Config {
  excludeFiles?: string[];
}
```

### `severity`

診断カテゴリごとにデフォルトの深刻度を制御します。

#### `parseError`

パースエラーの深刻度を制御します。`"off"` または `false` を設定するとパースエラーの報告を抑制できます。非致命のエラーは、これを設定するまで報告されません。フレームワークのパーサーがコンパイラの受け付けないマークアップに出すエラー（例: Vue の template 内の `<style>`）も含み、コードの一覧は [`parse-error`](/docs/migration/v4-to-v5/rules/parse-error) にあります。

```json class=config
{
  "severity": {
    "parseError": "warning"
  }
}
```

#### `deprecation`

非推奨のルール名に関する通知（v5 のルール体系再設計より前の名前で、現在も解決はできるが v6 で削除される予定のもの）の深刻度を制御します。デフォルトは `"warning"` です。`"off"` または `false` を設定するとこの通知を抑制できます。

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
    parseError?: 'error' | 'warning' | 'info' | 'off' | boolean;
    deprecation?: 'error' | 'warning' | 'info' | 'off' | boolean;
  };
}
```

### `rules`

[ルール](/docs/guides/applying-rules)を有効にしたり、詳細を設定します。各ルールの値は、文字列、数値、および配列のいずれかです。

`false`を指定した場合、ルールは**無効**になります。`true`を指定すると、各ルールが持つ**デフォルト値**として適用されます。

```json class=config
{
  "rules": {
    "rule-name": "value" // ここにルール名と値を設定します
  }
}
```

もしくは、**Object**で詳細を指定します。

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

省略可能です。省略した場合は、各ルールが持つ**デフォルト値**として評価されます。そのため、`severity`や`options`だけの設定はルールを有効にします。結合する元の設定（`extends`など）が`false`でも同じです。ルールを無効にするには`"rule-name": false`と書きます。

#### `severity`

`"error"`または`"warning"`を受け取ります。省略可能です。省略した場合は、各ルールが持つデフォルトの**深刻度**で評価されます。

#### `options`

ルールが定義する**Object**を受け取ります。省略可能です。フィールドの一部がデフォルト値を持つ場合があります。

<details>
<summary>非推奨の<code>option</code>フィールド</summary>

`option`フィールドは、`v3.0.0`から`options`に置き換えられました。互換性のために`option`を通しても適用できますが、**非推奨**です。代わりに`options`を使用してください。

</details>

#### ルール名について

ルール名はスラッシュを含む場合があります。その場合、そのルールがプラグインによるものであることを示します。スラッシュの前はプラグインがもつ名前空間です。スラッシュの後ろは、そのプラグイン固有の一意なルール名です。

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

プリセットは `namespace/rule-name` 形式の名前付きルールを定義します。名前付きルールは違反レポートに表示され、`rules` プロパティで個別にカスタマイズ可能です。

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

ベースルール名を`false`に設定すると、そのベースルールをラップしている名前付きルールグループ内の該当エントリが無効化されます。例えば、プリセットが以下のように定義されているとします：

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

設定に`"no-duplicate-id": false`を追加すると、グループ内の該当ベースルールだけが無効化されます：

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

同グループ内の`no-invalid-attr-value`は影響を受けずに有効のままです。これは全グループに適用されます — `a11y/id-duplication`と`html-standard/id-duplication`の両方が`no-duplicate-id`ベースルールをラップしている場合、両方とも無効化されます。この機能は後方互換性のために提供されています。

一覧は[プリセット内の名前付きルール](/docs/guides/presets#named-rules)を参照してください。

#### 名前付きルールグループ {#named-rule-groups}

`/` を含むキーと `rules` フィールドを持つ値を使って、独自の名前付きルールグループを定義できます。1つ以上のベースルールを名前空間でラップし、個別制御やメタデータの付与が可能になります。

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

`'normative'` または `'non-normative'` を受け取ります。省略可能です。チェックがHTML仕様の規範的要件に関するものか非規範的要件に関するものかを示すメタデータで、違反レポートに含まれますが、深刻度には影響しません。

- `'normative'`: MUST や REQUIRED の要件に対応するチェック。
- `'non-normative'`: SHOULD や RECOMMENDED の要件に対応するチェック。

MarkuplintのHTML仕様に基づく組み込みプリセットルールにはこの値が自動的に設定されます。ユーザーが独自に設定することも可能です — 例えば、MarkuplintがHTML仕様の更新にまだ対応していない場合や、Markuplintのバージョンアップがやむを得ずできない場合に利用できます。

:::warning
このフィールドはHTML仕様に基づくチェックのみを対象としています。独自ルールやハウスルールに対して使用しないでください。乱用すると、違反レポートに表示される準拠レベルを見たユーザーが、HTML仕様上の要件だと誤解する恐れがあります。
:::

##### `severity`

`'error'`、`'warning'`、または `'info'` を受け取ります。省略可能です。指定すると、グループ内の全ルールのデフォルト深刻度を上書きします。

##### `rules`

[`rules`](#rules)プロパティと同じ個別ルール設定を受け取りますが、名前付きルールグループのネストは受け付けません。必須です。ラップするベースルールを1つ以上含みます。

##### 複数エントリの命名規則

名前付きルールグループに1つのエントリがある場合、グループキーがそのままルール名になります。2つ以上のエントリがある場合、各エントリに`グループキー/ベースルール名`形式の派生名が付与され、グループキーはグループ名になります。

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

グループ名を使って複数エントリのグループを一括で無効化できます：

```json class=config
{
  "rules": {
    "my-project/checks": false
  }
}
```

#### 積み上げ動作 {#accumulation}

複数の名前付きルールグループが同じベースルールをラップしている場合（例: `a11y/id-duplication` と `html-standard/id-duplication`）、それぞれ独立して実行され、両方が違反を報告します。各名前付きルールは独立して制御できます：

```json class=config
{
  "extends": ["markuplint:a11y", "markuplint:html-standard"],
  "rules": {
    // a11y の観点のみ無効化。html-standard の観点は有効のまま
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
      option?: O;
      reason?: string;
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

特定の[要素にのみルールを適用](/docs/guides/applying-rules#applying-rules-to-specific-elements)させたい場合、このプロパティを指定します。値が配列であることに注意してください。

`selector`か`regexSelector`のどちらかが必要です。`rules`フィールドも必須です。個別のルール設定（[`rules`](#rules)プロパティのエントリと同じ形式）を受け取りますが、[名前付きルールグループ](#named-rule-groups)の定義（新しいグループの作成）は受け取れません。

ただし、プリセットが作成した仮想ルールをベースルール名や名前空間ワイルドカードで制御できます:

- **ベースルール名**: `"no-unknown-role": false` は仮想ルール `a11y/wai-aria/non-existent-role`（および `no-unknown-role` をラップする他のすべての仮想ルール）を無効化します
- **名前空間ワイルドカード**: `"a11y/*": false` は `a11y/` 名前空間内のすべての仮想ルールを無効化します
- **オプション上書き**: `"no-unknown-role": { "options": { ... } }` は `no-unknown-role` をラップする仮想ルールにオプションを伝播します

:::note
名前空間ワイルドカードは `false` のみ受け付けます。オプションを指定するには、具体的なルール名（ベースまたは仮想）を使用してください。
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

`/` を含む文字列（例: `a11y/html-lang`）を受け取ります。省略可能です。指定すると、[`rules`](#rules) プロパティで個別に設定可能な**名前付きルール**を作成します。主にプリセットで使用されます。

`rules` フィールドに1つのエントリがある場合、この名前がそのままルール名になります。2つ以上のエントリがある場合、各エントリに `name/ベースルール名` 形式の派生名が付与され、この名前はグループ名になります。グループは `rules["グループ名"]: false` で一括無効化できます。

#### `specConformance`

Named Rule Groupsの[`specConformance`](#spec-conformance)と同じです。

#### `rules` {#to-some-rules}

個別のルール設定（[`rules`](#rules)プロパティのエントリと同じ形式）を受け取りますが、[名前付きルールグループ](#named-rule-groups)の定義は受け取れません。必須です。ベースルール名と名前空間ワイルドカードに対応しています — 詳細は [nodeRules](#noderules) を参照してください。

#### `selector`

ターゲットにマッチさせるための[**セレクタ**](/docs/guides/selectors)を受け取ります。[`regexSelector`](#regexselector)を使用しない場合は必須です。

#### `regexSelector`

ターゲットにマッチさせるための**正規表現**を受け取ります。[`selector`](#selector)を使用しない場合は必須。

このフィールドには、`nodeName`、`attrName`、`attrValue`の各フィールドがあり、任意に正規表現を受け取ります。そのため、それぞれ省略が可能です。組み合わせる場合はAND条件となります。

正規表現はスラッシュで挟む必要があります。そうでない場合は、単なる文字列として適用されます。フラグは`d`・`g`・`i`・`m`・`s`・`u`・`v`・`y`です（`/^data-/i`）。大文字・小文字を区別しない比較（たとえばHTMLの属性名）では、書いたフラグに`i`が加わります。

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

正規表現で文字列をキャプチャし、[`rules`](#rules)プロパティの値に展開する**強力な機能**を備えています。先頭に$マークを付けたキャプチャ番号を変数として展開します。値は[Mustache](https://mustache.github.io/)形式で指定します。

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

もちろん、**名前付きキャプチャグループ**を使うことも可能です。名前を変数として展開します。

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

**名前付きキャプチャ**の使用を推奨します。番号付きキャプチャは衝突して上書きされる可能性があります。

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

`combination`フィールドを使えば、複雑な条件でも要素を選択できます。

```json class=config
{
  "nodeRules": [
    {
      "regexSelector": {
        "attrName": "img",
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

`combinator`は以下をサポートします。

<!-- textlint-disable ja-technical-writing/max-kanji-continuous-len -->

- `" "`: 子孫結合子
- `">"`: 子結合子
- `"+"`: 後方隣接兄弟結合子
- `":has(+)"`: 前方隣接兄弟結合子
- `"~"`: 後方兄弟結合子
- `":has(~)"`: 前方兄弟結合子

<!-- textlint-enable ja-technical-writing/max-kanji-continuous-len -->

ノードは無制限に深く定義できます。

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

特定の要素の子孫に何らかのルールを適用させたい場合、このプロパティで指定します。[`inheritance`](#inheritance)フィールドに`true`を指定すると、対象要素の**すべての子孫ノードに適用**され、指定しなければ**子ノードのみに適用**されます。ノードには、テキストとコメントも含まれます。値が配列であることに注意してください。

:::note

このプロパティは[`inheritance`](#inheritance)フィールドを持つこと以外は、[`nodeRules`](#noderules)プロパティと同じフィールドを受け取ります。

:::

#### `inheritance`

論理値を受け取ります。省略可能で、デフォルトは`false`です。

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

[**プリテンダー**](/docs/guides/beyond-html#pretenders)機能は、カスタムコンポーネントをネイティブのHTML要素のように見せかける機能です。いくつかのルールで、コンポーネントをレンダリングされた結果の要素として評価するために利用します。

値はプリテンダー定義の**配列**、または`data`、`scan`などのフィールドを持つ**オブジェクト**のいずれかです。

#### `selector`

対象コンポーネントにマッチさせるための[**セレクタ**](/docs/guides/selectors)を受け取ります。必須です。

:::caution 標準 HTML 要素は対象外
セレクタが標準 HTML / SVG / MathML 要素にマッチする pretender エントリは暗黙的に無視されます。pretender は custom component（Web Components、JSX/Vue/Svelte 等の authored component、または HTML パースで spec エントリがない不明な名前）のみが対象です。`<button>` や `<h1>` を指定しても何も起きません（[移行ガイド](/docs/migration/v4-to-v5/config#pretender-が標準-html-要素には適用されなくなった)を参照）。

Vue ドキュメントでは、何が標準かは Vue 自身のネイティブタグのリストで決まります。リストにないタグ（`<marquee>`、`<search>`）は、コンポーネントがインポートまたは登録されていれば Vue がコンポーネントとして解決するため、pretender が適用されます。
:::

#### `as`

**要素名**もしくは**要素のプロパティ**を受け取ります。必須です。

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

**要素名**を受け取ります。必須です。

#### `as.namespace`

`"html"`、`"svg"`、`"math"`のいずれかを受け取ります。省略可能です。

省略した場合、コンポーネントを使った場所に同じ名前の要素を書いたときと同じ名前空間になります。`svg`と`math`はそれぞれの名前空間に入り、それ以外は親の名前空間を引き継ぎます（`foreignObject`の中はHTMLです）。コンポーネントに渡した子要素は、コンポーネントがそれを描画する要素の名前空間になります。

[`slots`](#pretenders/as-slots)の配列に指定した要素は、一番外側の要素の直下にあるものとして扱います。そうでない要素、たとえば`svg`の中の`foreignObject`の内側にある要素には名前空間を指定してください。

#### `as.inheritAttrs`

レンダリングされた要素が、コンポーネントで定義された属性を公開するかどうかを論理値を受け取ります。省略可能です。省略した場合のデフォルト値は`false`です。

pretenderの要素を、その属性を読むルール（`meter-value-bounds`、`label-for-references-labelable`など）が判定するのは、これが`true`のときだけです。これがないと、コンポーネントを使う側が書いた属性が要素に届くことがmarkuplintには分からないためです。要素を`element`と[`as.elementFromAttr`](#pretenders/as-element-from-attr)のどちらが決める場合も同じです。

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
  {/* レンダリングされたdiv要素がaria-live="polite"を持つものとして評価します。  */}
  <MyComponent aria-live="polite">Lorem Ipsam</MyComponent>
</div>
```

#### `as.omitInheritedAttrs`

属性名の配列を受け取ります。コンポーネントが自分で消費して渡さないpropsで、`as.inheritAttrs`はこれらを要素に与えません。省略可能です。`as.inheritAttrs`がなければ何もしません。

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
  /* <p title="Lorem Ipsam">として評価します。`align`はTextのpropsで、p要素の属性ではありません。 */
}
<Text align="center" title="Lorem Ipsam">
  Lorem Ipsam
</Text>;
```

名前は大文字小文字を区別せずに比較します。JSXのスキャナー（Vue・Svelte・Astroのテンプレートのスキャナーは書き出しません）は、コンポーネントが残りのpropsと並べて分割代入したpropsを書き出します（`({ align, ...rest }) => <p {...rest} />`）。

#### `as.elementFromAttr` {#pretenders/as-element-from-attr}

属性名を受け取ります。省略可能です。

要素は、コンポーネントを使う側が書いたその属性の値になります。`as.element`は、その属性が書かれていないときにコンポーネントが描画する要素です。その属性はコンポーネントが自分で消費するpropなので、`as.inheritAttrs`は要素に与えません。描画されるときまで分からない値（`as={tag}`）と空の値は要素を指さず、コンポーネントはどのpretenderにも記述されていないものとして評価されます。コンポーネント名（`as="Link"`）はコンポーネントです。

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
<Text>{/* <p>として評価します */}</Text>
<Text as="h2">{/* <h2>として評価します */}</Text>
```

#### `as.attrs`

配列を受け取ります。レンダリングされた要素に指定した属性を持っているものとして評価されます。省略可能です。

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
  {/* レンダリングされたimg要素がsrc属性とalt="Lorem ipsam"を持つものとして評価されます。*/}
  <MyComponent />
</div>
```

#### `as.attrs[].name`

属性名を受け取ります。必須です。

#### `as.attrs[].value`

属性値を受け取ります。省略可能です。省略した場合、その属性は真偽値属性になります。

- **文字列**: 静的な値です。
- **`{ "fromAttr": "name" }`**: コンポーネントが持つ属性の値です。その属性がリテラル（`<MyButton kind={false} />`）であれば、コンポーネントが渡す先の要素の属性名で、フレームワークの描画結果として扱われます。その属性がそれ以外の式（`<MyButton kind={kind} />`）であれば、値も動的になります。コンポーネントがその属性を持たない場合、要素はその属性を空の値で持ちます。
- **`{ "fromAttr": "name", "omitIfMissing": true }`**: 同上ですが、コンポーネントがその属性を持たない場合、要素もその属性を持ちません。省略可能なpropをそのまま渡すコンポーネントが描画する結果です（`<button type={kind}>`は`kind`が`undefined`のとき`type`を持ちません）。
- **`{ "expression": "code" }`**: コンポーネントのソースで、その属性が書かれているコードです。`aria-busy={true}`なら`{ "expression": "true" }`、`tabIndex={selected ? 0 : -1}`なら`{ "expression": "selected ? 0 : -1" }`です。コードの中のリテラル（`true`、`false`、`null`、`undefined`、文字列、数値）は、要素に直接書いた場合と同じく、フレームワークの描画結果として扱われます。`aria-busy={true}`は`aria-busy="true"`、`disabled={false}`は属性なしで、`aria-busy`の`{ "expression": "\"true\"" }`は`{ "expression": "true" }`と同じです。それ以外のコードは動的な値です。スキャナーが書くので、手で書くことはあまりありません。
- **`{ "dynamic": true }`**: 属性は存在しますが、値はコンポーネントがレンダリングされるまで分からず、コードも分からない場合に指定します。ルールは動的な値として扱い、検証しません。

`fromAttr`は、使用箇所の属性を、それを描画するフレームワークの規則で探します。Vueでは`my-label`と`myLabel`は同じpropですが、`mylabel`は別のpropです。JSXではpropを完全一致で照合するため、`Label`と`label`は別のpropです。HTMLベースの構文では、DOMが属性名を比較するのと同じく、ASCIIの大文字・小文字を区別せずに比較します。`fromAttr`には、コンポーネントがpropを宣言している綴りのとおりに名前を書いてください。

使用箇所に同じ属性が2つ書かれている場合、`fromAttr`はフレームワークが残す方を読みます。JSXとMDXでは後ろの方（後のpropが前のpropを置き換えます）、VueとHTMLベースの構文では最初の方です。JSXの`<MyButton label="a" label="b" />`は`b`になります。

:::caution[実験的機能]
`fromAttr`が属性を探す方法は**実験的**であり、将来のリリースで変更される可能性があります。
:::

#### `as.aria`

ARIAのプロパティをObjectで受け取ります。現在段階では`name`フィールドしかありません。省略可能です。

#### `as.aria.name`

**アクセシブルな名前**を論理値もしくはObjectで受け取ります。コンポーネントが名前を**明確に**持っている場合は`true`を指定する。そうでなければ、その名前を参照する属性名を`fromAttr`に設定する。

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
  {/* アクセシブルな名前が「my icon name」であるとして評価します。 */}
  <MyIcon label="my icon name" />
</div>
```

#### `as.slots` {#pretenders/as-slots}

:::caution[実験的機能]
このプロパティは**実験的**であり、将来のリリースで変更される可能性があります。
:::

コンポーネントが子要素を受け入れるか、スロットを持つかどうかを指定します。省略可能です。

- **`null`**: コンポーネントは子要素を受け入れない、またはスロットを持ちません。例えば、`<img>`（void要素）としてレンダリングされるコンポーネントです。
- **`true`**: コンポーネントは子要素を受け入れ、ラッパー要素が最も外側の要素です。
- **配列**: 子要素を包む要素が最も外側の要素ではない場合に、その要素を要素仕様として記述します。コンポーネントに渡された子要素は、最も外側の要素ではなくこの要素に対して評価されます。配列に2つ以上の仕様がある場合、子要素がどの仕様に属するかが分からないため、子要素は検証されません。

```jsx
// このコンポーネントは子要素を受け入れる — slotsはtrueにすべき
const Wrapper = ({ children }) => <div>{children}</div>;

// このコンポーネントは子要素を受け入れない — slotsはnullにすべき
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

子要素が内側の要素に包まれている場合は、その要素を指定します。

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

`<Card><div></div></Card>` は、`div`要素が`p`要素の中では許可されないため報告されます。

#### `as.contents` {#pretenders/as-contents}

:::caution[実験的機能]
このプロパティは**実験的**であり、将来のリリースで変更される可能性があります。
:::

コンポーネントが、最も外側の要素の中にレンダリングするものを順番に指定します。省略可能です。`slots`配列の仕様の中では、その要素の中にレンダリングするものを指定します。

- **`{ "element": "img", "attrs": [...] }`**: コンポーネントがその位置にレンダリングする要素です。次のプロパティも指定できます。
  - **`contents`**: その要素の中身を、同じ形式のリストで指定します。空のリストは、中身が何もないことを表します。省略した場合、中身は分からないものとして扱います。
  - **`optional`**: 条件やループの中にあり、レンダリングされないことがある要素の場合に`true`を指定します。
  - **`inheritAttrs`**と**`omitInheritedAttrs`**: [`as.inheritAttrs`](#asinheritattrs)と同じく、使用側で書かれた属性をその要素が持つことを表します。
  - **`dynamicAttrs`**: 宣言していない属性を持つ可能性がある場合に`true`を指定します。
- **`{ "text": "Save" }`**: コンポーネントが常にその位置にレンダリングするテキストです。
- **`{ "slot": true }`**: コンポーネントに渡された子要素が置かれる位置です。
- **`{ "dynamic": true }`**: その位置にレンダリングされるものの内容が分からない場合（式、条件分岐、別のコンポーネントなど）に指定します。必須の子要素が欠けていることの検査はスキップされます。

`permitted-contents`などのコンテンツを検査するルールは、要素の子をこのリストとして評価し、`{ "slot": true }`の位置に渡された子要素を置きます。リストに`{ "slot": true }`がない場合、渡された子要素はリストの後ろに置かれます。ただし、`slots`が配列のときは別です。渡された子要素はその配列のいずれかの要素の中にあるので、`{ "slot": true }`を持つその要素がリストになければ、リストは読まれません。省略した場合、渡された子要素がコンテンツのすべてです。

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

`<Picture />`は、コンポーネント自身が`img`要素をレンダリングするため、`img`要素の欠如は報告されません。`<Details></Details>`は、`summary`要素を用意できるのは使用側だけなので、`summary`要素の欠如が報告されます。

子要素を内側の要素が包む場合は、その要素の`contents`に`{ "slot": true }`を置きます。`slots`だけではその要素の隣にレンダリングされるものを表せませんが、`contents`なら表せます。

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

ルールは、`contents`の要素とテキストを、コンポーネントに渡された子要素と合わせて、ページにあるとおりに読みます。

- 要素のコンテンツ、ロール、アクセシブルな名前の判定に使います。`slots`が`null`のコンポーネントに渡された子要素は、名前になりません。
- リストの要素とスロットのラッパー要素のidは、コンポーネントが置かれたツリーのidとして扱います。`no-refer-to-non-existent-id`はそのidへの参照を報告せず、`no-duplicate-id`はそのidを数えて、重複をコンポーネントの位置に報告します。
- リストから分からないことは報告しません。`contents`のない要素の中身と、`{ "dynamic": true }`の内容がそうです。例えば、名前になりうるものがそのような項目だけのコンポーネントを、`require-accessible-name`は報告しません。
- デフォルト以外のスロットを表す項目はありません。そこに渡されたもの（Vueの`<template #head>`、Astroの`slot="head"`）は、レンダリングされるものがリストから分からない位置にあるとみなします。リストがすべてを示している場合は、コンポーネントのどこにでもありうるとみなします。

コンポーネントがルートに複数の要素をレンダリングする場合は、`element`に`"#fragment"`を指定します。コンポーネント自身は要素ではなく、その`contents`が親の中でコンポーネントの位置に置かれます。

#### `filePath` {#pretenders/file-path}

:::caution[実験的機能]
このプロパティは**実験的機能**であり、今後のリリースで変更される可能性があります。
:::

コンポーネントを宣言したファイルを`<path>:<line>:<column>`の形式で指定します。手で書く場合は`:<line>:<column>`を省略できます。省略可能です。

プリテンダーと要素の対応づけは、[`selector`](#selector)だけで行います。同じセレクターのエントリが複数あるときは、リントするファイルがその名前でインポートしているファイルを`filePath`としているエントリを残します。`filePath`のないエントリは、この方法では区別できません。

スキャン（`scan`、`auto`）は、この値を自動で書き込みます。手で書く相対パスの基準は、[パスの解決](#resolving-specified-paths)を参照してください。

`filePath`のあるエントリ（手で書いたもの、スキャンが書いたもの、`files`や`imports`のデータにあるもの。`npx @markuplint/pretenders`が書き出すデータも含みます）は、`@markuplint/pretenders`が、リントするファイルがインポートしているファイルと照合します。`markuplint`はこれをインストールしません。[`scan`](#pretenders/scan)の手順でインストールしてください。ない場合、markuplintはその旨のメッセージで失敗します。

`npx @markuplint/pretenders`が書き出すデータをコミットしている場合は、パッケージを更新したあとにコマンドをもう一度実行してください。データにあるのは、書き出したリリースのスキャナーが読み取れた内容です。ルールは、それをコンポーネントがレンダリングするものとして読みます。`.astro`のコンポーネントの文字列と名前は、Astro 7のコンパイラーに合わせて読みます。タグに接する改行は文字列にならず、変数のメンバー（`<motion.div>`）はコンポーネントです。

#### `scan` {#pretenders/scan}

:::caution[実験的機能]
このプロパティは**実験的**であり、将来のリリースで変更される可能性があります。
:::

`pretenders`の**オブジェクト形式**を使用する場合、`scan`フィールドで**動的コンポーネントスキャン**を有効にできます。すべてのコンポーネントを手動でリストアップする代わりに、markuplintがコンポーネントファイルをスキャンしてプリテンダーマッピングを自動的に発見します。

`markuplint`がインストールしない`@markuplint/pretenders`が必要です。プロジェクトに追加してください。Vue、Svelte、Astroのファイルをスキャンするには、その言語のパーサーパッケージ（`@markuplint/vue-parser`、`@markuplint/svelte-parser`、`@markuplint/astro-parser`）も必要です。`@markuplint/pretenders`がない場合、markuplintはインストール方法を示すメッセージで失敗します。

```shell npm2yarn
npm install -D @markuplint/pretenders
```

ファイルの拡張子によってスキャナーが決定されます:

- `.js`, `.jsx`, `.ts`, `.tsx` → JSXスキャナー
- `.vue`, `.svelte`, `.astro` → テンプレートスキャナー

コンポーネントは宣言の名前（`export const Button = …`、`function Button() {…}`）で名前がつきます。名前を持たないコンポーネント、つまりVue・Svelte・Astroのファイルと、JSX/TSXの名前のないdefault export（`export default () => …`、`export default function () {…}`、`export default memo(() => …)`）は、ファイル名をPascalCaseにした名前になります。`button-group.tsx`は`ButtonGroup`になり、`index`ファイルはディレクトリ名をとります（`Card/index.tsx`は`Card`）。ファイル名がJavaScriptの識別子にならない場合（`[id].vue`、`+page.svelte`、`404.tsx`、`Button.client.vue`）、そのコンポーネントは名前を持たず、pretenderになりません。

Reactのクラスコンポーネントも読まれます。`Component`または`PureComponent`（`React.Component`も可。型引数があってもかまいません）を継承し、インスタンスの`render`（メソッド、または関数を持つプロパティ）を持つクラスは、その`render`が返す要素のpretenderになり、`this.props.x`と`const { x } = this.props`はそのpropsとして扱われます（`children`は内容であり、propとしては扱われません）。基底クラスは名前だけで判定されます（`Component`のimport元は確認しません）。そのため、それ以外の名前を継承するクラス（プロジェクト独自の基底クラス、`Preact.Component`、`import { Component as C }`）は読まれません。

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

スキャンするコンポーネントファイルのglobパターン（またはglobパターンの配列）。必須です。
相対パターンは、設定ファイルのあるディレクトリが基準となります。

##### `scan[].ignoreComponentNames`

スキャン結果から除外するコンポーネント名の配列。ファイル名からつけた名前も対象です。省略可能です。

#### `data`（オブジェクト形式） {#pretenders/data}

オブジェクト形式を使用する場合、インラインのプリテンダー定義は`data`フィールドに記述します:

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
このプロパティは**実験的機能**であり、将来のリリースで変更される可能性があります。
:::

オブジェクト形式を使用する場合、`auto: true`を指定すると、`data`/`scan`をあらかじめ設定しなくても、リント対象ファイル自身のimportグラフをスキャンしてプリテンダーを解決します。[`scan`](#pretenders/scan)と同じく、`@markuplint/pretenders`が必要です:

```json class=config
{
  "pretenders": {
    "auto": true
  }
}
```

importをたどる段数は、lint対象ファイルから最大8段です。JS/TSファイル（lint対象ファイル自身がMDXの場合はそのファイルも）の再エクスポート（`export ... from`）もimportと同じようにたどるため、バレルファイル経由でimportしたコンポーネントも見つかります。バレルファイルを経由する分も1段に数えます。文字列リテラルを指定した動的`import()`（Reactの`lazy(() => import('./Item'))`など）もimportと同じようにたどりますが、テンプレートリテラルや変数を指定したものはたどりません。オブジェクト形式で変更できます。`0`を指定するとlint対象ファイル自身だけが対象になります。`extends`で設定をマージする場合、後の設定の`auto`が前の設定の`auto`を丸ごと置き換えるため、`{}`を指定すると上限は8に戻ります:

```json class=config
{
  "pretenders": {
    "auto": { "depth": 3 }
  }
}
```

設定済みのファイル集合を一度だけ事前スキャンする`scan`とは異なり、`auto`はリント対象ごとに実行され、リント対象ファイルが実際に（推移的に）importしているコンポーネントのみを対象とします。そのため、無関係なファイルにある同名コンポーネントが衝突することは構造的にありません。ただし、次のトレードオフがあります:

- watchモードやエディタセッションでは、`auto`（と`scan`）が読み込んだコンポーネントファイルも設定ファイルとあわせて監視されるため、いずれかを編集すると、それを使っているファイルが再lintされます。監視されないため、設定を変更するまで反映されないのは、まだ存在しないコンポーネントファイル（`scan`のglobに新しく一致したファイル、削除後に戻ってきたファイルを含みます）、`node_modules`配下のファイル、`files`と`imports`のファイルです。lint対象のファイル自身の編集（importの追加・削除・変更）は、そのファイルの次回のlintに反映されます。
- `auto`を指定できるのは`pretenders`の**オブジェクト形式**のみです。配列形式の省略記法では指定できません。

コンポーネントは、lint対象のファイルがつけた名前で解決されます。名前を変えたnamed import（`import { Named as A }`）、任意の名前で受けたdefault import（`import B from './DefNamed'`）、barrelファイルで名前を変えて再exportされたコンポーネントが対象です。`lazy()`・`defineAsyncComponent()`・`dynamic()`・`loadable()`・`Loadable()`の結果を変数（またはVueの`components`のキー、あるいは`memo(lazy(...))`のような別の呼び出しを経由して）に代入したコンポーネント、および、`await`した動的`import()`を変数に受けたコンポーネント（`const { Item } = await import('./Item')`）、および、`.then`コールバックの唯一の文（またはアロー関数の式本体）が、それまで何も保持しない変数に代入するコンポーネント（`let Item; import('./Item').then(m => { Item = m.default })`。変数は初期化子なし、または`null`、`undefined`、引数なしか`null`・`undefined`を渡した`$state()`・`$state.raw()`のいずれかで、exportされず（`export let Item`、`export { Item }`、`export default Item`）、ほかに書き込まれないことが条件です。`Item = m`はモジュール全体をnamespaceとして対応づけます。テンプレートが行う書き込み（`bind:this={Item}`など）は、スクリプトだけを読むため見えません）は、そのexportをstatic importしたときと同じように（`lazy()`などはdefault export、`await`した`import()`は受けたexport）、その名前で、読み込むファイルに対応づけられます。`useMemo(() => import('./Item'), [])`のように、これらのローダーではない呼び出しは、名前を付けません。プロジェクト独自のヘルパー（`lazyWithRetry`など）も同じです。名前で対応づけたいときは、これらのローダーで読み込むか、`await`した`import()`から受けてください。型の位置のimport（`typeof import('./Item')`）は何も読み込まないため、たどりません。ローダーは、メンバーとして呼び出された場合（`React.lazy()`）や、ファイルがimportで別名を付けた場合（`import { lazy as l } from 'react'`、または`next/dynamic`・`@loadable/component`のdefault importを任意の名前で受けた場合）も対象です。ローダー関数は、`import()`を第1引数に取る呼び出しを経由してもよく（`lazy(() => delayForDemo(import('./Item')))`）、1つのexportを返してもよく（`.then(m => m.Item)`、`.then(({ Item }) => ({ default: Item }))`。`.then(m => m)`はdefault export。第2引数に拒否ハンドラーがある`.then`は名前を付けません）、最初の文でモジュールを読み、2番目の文で返してもかまいません（`async () => { const m = await import('./Item'); return m; }`）。ローダー関数は、ローダーの呼び出しが受け取る名前に保持されていてもかまいません（`const load = () => import('./Item'); const Foo = lazy(load);`、`function load() { return import('./Item'); }`、`{ loader: load }`）。その場合、コンポーネントは、そのような呼び出しの結果を代入した変数のそれぞれの名前で解決されます。同じ関数を受け取る呼び出しが2つあれば、2つの名前が付きます。宣言のあとで値を代入する名前（`let load; load = () => import('./Item')`、または`let load = …; load = …`）はたどりません。Svelteのテンプレートでは、`{#await import('./Item.svelte') then { default: Item }}`は`const { default: Item } = await import('./Item.svelte')`と同じように`Item`を対応づけ、`then m`は`const m = await import('./Item.svelte')`と同じようにモジュール全体を対応づけます。Vueのファイルで`lang="tsx"`または`lang="jsx"`を宣言したスクリプトは`.tsx`ファイルと同じように読まれるため、JSXを含んでいてもimportが見つかります。MDXファイルのESMに、es-module-lexerで読めないJSXが含まれている場合は、TypeScriptパーサーがTSXとして読みます。ただし、TypeScriptパーサーが構文エラーを見つけたスクリプトは、importがないものとして扱われます。ローダーは名前だけで判定されます（`x.lazy(...)`も対象で、importしているモジュールは確認しません）。そのため、他のライブラリの`lazy`や`dynamic`という名前の関数も、ローダーとみなされます。ファイルが別の名前で呼び出すローダーは、その名前の出どころまでたどられます。代入で作った別名（`const l = React.lazy`、`const { lazy: l } = React`、`const d = require('next/dynamic')`）は、`import { lazy as l }`と同じようにローダーです。名前は呼び出しを囲む最も近い宣言で判断されるため、そのような名前で別のものを保持する関数・引数・変数（`function dynamic(...) {}`。ファイル直下でも関数の中でも）は、ローダーとみなされません。ファイルがローダーの呼び出しをexportしている場合（`export default lazy(() => import('./b/Item'))`、`export const Slow = lazy(...)`）、別のファイルがどの名前でimportしても、読み込み先のモジュールのコンポーネントに解決されます。変数の名前は、コンポーネント名として使える名前（小文字で始まる名前は下記のとおり対象外）であれば何でもかまいません。namespace import（`import * as UI`、`const UI = await import('./ui')`のようにモジュール全体を変数に受けたもの、またはモジュールが`export * as UI from`でexportするnamespace）は、そのnamespaceがexportするコンポーネントごとに、メンバータグ（`<UI.Button>`、入れ子のnamespaceなら`<UI.Sub.Button>`）の名前で対応づけられます。セレクタでは`.`がクラスの始まりと解釈されるため、セレクタは`UI\.Button`と書かれます。`default`もメンバーです（defaultエクスポートを持つモジュールでは`<UI.default>`。素の`export *`は`default`を引き継ぎません）。Svelte・Vue・Astroのファイルのnamespace（`import * as m from './Item.svelte'`）では、そのファイルのただ1つのコンポーネントが`<m.default>`になります。`import * as UI from './ui'; export { UI }`のように再exportされたnamespaceも対象です。ドットを含むタグは頭文字の大小にかかわらずコンポーネントなので、namespaceの名前は頭文字では判断されません。namespaceではなく小文字で始まる名前（`import myButton from './Foo'`）には適用されません。JSX・MDX・Svelte・Astroでは、小文字で始まるタグは変数への参照ではなくHTML要素であり、その名前でコンポーネントを登録すると`<myButton>`がコンポーネントとして扱われてしまうためです。Vueはkebab-caseのタグをPascalCaseでimportしたコンポーネントに解決し、PascalCaseを推奨しているため、小文字の名前はVueでも対象外です。名前は、最大7段の再export（`export { X } from`、`export * from`、`export * as X from`の連鎖。宣言しているファイルが連鎖の8番目のファイルです）をたどって解決されます。それより先にある名前は解決されません。この上限は固定で、たどる範囲の`depth`とは別です。`scan`にはlint対象のファイルがないため、その名前は、コンポーネントが宣言されている名前になります（名前を持たないコンポーネントは[`scan`](#pretenders/scan)を参照）。

たどった先で解決できないコンポーネント（`Tabs.Root`のように`node_modules`にあるもの、`depth`の上限より先にあるもの）に行き当たった場合、そのコンポーネントが何を描画するかは分かりません。そのため、ラッパーは同じ名前のHTML要素としてではなく、直接書かれたコンポーネントと同じように扱われます。これは、先頭が大文字、または`.`を含むすべての名前に適用され、手書きの`as`も含みます。HTML要素の名前は小文字で書いてください。

同じセレクターに対しては、`files`・`imports`・`data`・`scan`など他のプリテンダー解決元が先に解決されるため、`auto`よりも優先されます。

#### インターフェイス {#pretenders/interface}

```ts
interface Config {
  pretenders?:
    | Pretender[]
    | {
        data?: Pretender[];
        scan?: PretenderScanConfig[]; // @experimental
        auto?: boolean | { depth?: number }; // @experimental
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

このオプションは、[`overrides`](#overrides) セクションの振る舞いを制御します。このオプションを設定することで、プロジェクトの特定の部分に適用する異なるLintルールの設定の扱い方を指定できます。

#### `reset`

リセットモードでは、`overrides` セクションの設定は全く新しい設定として扱われ、既存の設定は無視されます。このモードは、特定のファイルやディレクトリに完全に新しいLintルールを適用したい場合に役立ちます。**`overrides` セクションに指定された設定のみが使用され、他の設定は適用されません。**

#### `merge`

このモードを選択すると、`overrides` セクションで指定された設定が既存の全体設定とマージされます。具体的には、`overrides` セクションに記載されたルールが追加されたり、既存のものを上書きしますが、他の設定は保持されます。このモードは、既存の設定に対して部分的な変更や追加を行いたい場合に適しています。

:::note 既定値と推奨

`overrideMode` の既定値は、互換性を保つために `reset` に設定されています。この設定は、デフォルトで `overrides` セクションが既存の設定を完全に置き換え、特定のファイルやディレクトリに特化したクリーンな状態を提供することを保証します。

既存のルールと新しいルールを融合させるより一般的な振る舞いを期待する場合は、`overrideMode` を `merge` に明示的に設定するべきです。これにより、`overrides` の設定がグローバル設定とシームレスに統合され、指定された変更のみが適用される一方で、既存のルールも維持されます。

:::

#### インターフェイス {#overridemode/interface}

```ts
interface Config {
  overrideMode?: 'reset' | 'merge';
}
```

### `overrides`

`overrides`オプションを指定すると、特定のファイルに対して設定を上書きできます。キーに指定されたglob形式のパスに適用します。([minimatch](https://www.npmjs.com/package/minimatch)を用いて解決されます)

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

以下のプロパティを上書きできます。

- [`plugins`](#plugins)
- [`parser`](#parser)
- [`parserOptions`](#parseroptions)
- [`specs`](#specs)
- [`excludeFiles`](#excludefiles)
- [`rules`](#rules)
- [`nodeRules`](#noderules)
- [`childNodeRules`](#childnoderules)
- [`pretenders`](#pretenders)

これらの値の中にある相対パスは、`overrides`を宣言した設定ファイルのあるディレクトリが基準となります（[パスの解決](#resolving-specified-paths)を参照）。

#### インターフェイス {#overrides/interface}

```ts
interface Config {
  overrides?: {
    [path: string]: Omit<Config, 'extends' | 'overrideMode' | 'overrides'>;
  };
}
```
