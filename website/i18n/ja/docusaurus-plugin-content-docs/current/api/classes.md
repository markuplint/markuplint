# クラス

## `MLEngine`

### コンストラクタ

```js
new MLEngine(file, options);
```

#### `file`

- `MLFile`
- 必須

静的メソッド`toMLFile`で、`MLFile`のインスタンスを作ります。

```js
const file = await MLEngine.toMLFile('./path/to/page.html');
```

#### `options`

- `Object`
- 省略可

| プロパティ          | 型         | 省略可 | 解説                                                                                                                                                                                        |
| ------------------- | ---------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `configFile`        | `string`   | ✓      | 設定ファイル。指定すると設定ファイルの自動検索は行われません。`extends`の値と同じく、モジュール名またはパスとして解決されます。相対パスは作業ディレクトリが基準です                         |
| `config`            | `Object`   | ✓      | 設定。相対パスは作業ディレクトリが基準                                                                                                                                                      |
| `defaultConfig`     | `Object`   | ✓      | 自動検索で見つからなかったとき、または自動検索を行わないときにフォールバックとして使われる設定。相対パスは作業ディレクトリが基準                                                            |
| `noSearchConfig`    | `boolean`  | ✓      | 設定ファイルを自動で検索しない                                                                                                                                                              |
| `locale`            | `string`   | ✓      | ロケール（言語設定）                                                                                                                                                                        |
| `fix`               | `boolean`  | ✓      | 実行後、修正したコードを返します                                                                                                                                                            |
| `ignoreExt`         | `boolean`  | ✓      | 拡張子の種類に関係なく、ファイルを評価します                                                                                                                                                |
| `rules`             | `Object[]` | ✓      | 追加するカスタムルール                                                                                                                                                                      |
| `importPresetRules` | `boolean`  | ✓      | 組み込みルールを読み込みます。デフォルト値は`true`です                                                                                                                                      |
| `debug`             | `boolean`  | ✓      | デバッグログを出力                                                                                                                                                                          |
| `watch`             | `boolean`  | ✓      | 設定ファイル、または`pretenders`が読み込むコンポーネントファイルが更新されたときに、`lint`イベントを発生させます。対象のファイルは監視されないため、編集した内容は`setCode`で渡してください |

### メソッド

#### `exec`

```js
const result = await engine.exec();

if (result) {
  const { violations, filePath, sourceCode, fixedCode } = result;
}
```

##### 引数

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

なし

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->

##### 戻り値

- `Promise<Object|null>`

| Property     | Type       | Description                                                                                 |
| ------------ | ---------- | ------------------------------------------------------------------------------------------- |
| `violations` | `Object[]` | 結果の配列                                                                                  |
| `filePath`   | `string`   | 検証したファイル名（絶対パス）                                                              |
| `sourceCode` | `string`   | 元のソースコード                                                                            |
| `fixedCode`  | `string`   | 修正されたソースコード（`fix`オプションを指定しなかった場合は、元のコードと同じになります） |
