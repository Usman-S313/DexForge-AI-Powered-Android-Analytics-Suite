/**
 * Custom Monaco language for Dalvik bytecode (smali).
 *
 * Registered once on the first Monaco load via `registerSmaliLanguage(monaco)`.
 * Highlights Android assembly opcodes, directives, registers, type descriptors,
 * strings and comments so decompiled `.smali` files render like first-class code.
 *
 * Guards against double registration — Monaco throws if a language id is
 * registered twice.
 */

const SMALI_ID = "smali";

// The Dalvik instruction set (common opcodes). invoke-* handled separately so
// they can be styled distinctly.
const OPCODES = [
  "move-result",
  "move-result-object",
  "move-exception",
  "return-void",
  "return",
  "return-object",
  "return-wide",
  "const",
  "const-string",
  "const-class",
  "new-instance",
  "new-array",
  "array-length",
  "throw",
  "goto",
  "if-eq",
  "if-ne",
  "if-lt",
  "if-ge",
  "if-gt",
  "if-le",
  "if-eqz",
  "if-nez",
  "if-ltz",
  "if-gez",
  "if-gtz",
  "if-lez",
  "aget",
  "aput",
  "iget",
  "iput",
  "sget",
  "sput",
  "check-cast",
  "instance-of",
  "monitor-enter",
  "monitor-exit",
  "add-int",
  "sub-int",
  "mul-int",
  "div-int",
  "rem-int",
];

// Directives — the `.method`, `.field`, `.class`, etc. lines.
const DIRECTIVES = [
  "class",
  "super",
  "source",
  "implements",
  "field",
  "end-field",
  "method",
  "end-method",
  "registers",
  "locals",
  "prologue",
  "line",
  "param",
  "parameter",
  "annotation",
  "end-annotation",
  "subannotation",
  "enum",
  "array-data",
  "packed-switch",
  "sparse-switch",
];

export function registerSmaliLanguage(monaco) {
  if (!monaco || monaco.languages.getLanguages().some((l) => l.id === SMALI_ID)) {
    return;
  }

  monaco.languages.register({ id: SMALI_ID });

  monaco.languages.setMonarchTokensProvider(SMALI_ID, {
    defaultToken: "",
    tokenPostfix: ".smali",
    keywords: OPCODES,
    directives: DIRECTIVES,

    tokenizer: {
      root: [
        // comments
        [/#.*$/, "comment"],

        // invoke-* family (most common suspicious opcode group)
        [/\binvoke-(virtual|direct|static|super|interface|range)\b/, "keyword.invoke"],

        // directives: .method, .field, .class ...
        [
          new RegExp(`\\.(${DIRECTIVES.join("|")})\\b`),
          "keyword.directive",
        ],

        // generic opcodes
        [new RegExp(`\\b(${OPCODES.join("|")})\\b`), "keyword"],

        // registers: v0..v15, p0..p15
        [/\b[vp](\\d|[0-9]\\d?)\b/, "number.register"],
        [/[\b]([vp]\\d{1,2})\b/, "number.register"],

        // type descriptors  Lcom/example/Foo;
        [/L[\w/$]+;/, "type"],

        // primitive type arrays / method types
        [/\[[ZBSCIJFD]+/, "type"],

        // method references  ...->name(args)ret
        [/->/, "delimiter"],

        // strings
        [/"(?:[^"\\]|\\.)*"/, "string"],

        // numbers / hex
        [/0x[0-9a-fA-F]+/, "number.hex"],
        [/-?\d+(?:\.\d+)?/, "number"],

        // labels
        [/:\w+/, "tag.label"],
        [/\.[a-z][\w-]*/, "keyword.directive"],
      ],
    },
  });

  // Language config: brackets, auto-closing, comments.
  monaco.languages.setLanguageConfiguration(SMALI_ID, {
    comments: { lineComment: "#" },
    brackets: [
      ["{", "}"],
      ["[", "]"],
      ["(", ")"],
    ],
    autoClosingPairs: [
      { open: "{", close: "}" },
      { open: "[", close: "]" },
      { open: "(", close: ")" },
      { open: '"', close: '"' },
    ],
    surroundingPairs: [
      { open: "{", close: "}" },
      { open: "[", close: "]" },
      { open: "(", close: ")" },
      { open: '"', close: '"' },
    ],
  });

  // Theme: bake a few custom token colors into a DexForge theme.
  monaco.editor.defineTheme("dexforge-dark", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "keyword.invoke", foreground: "f85149", fontStyle: "bold" },
      { token: "keyword.directive", foreground: "bc8cff" },
      { token: "keyword", foreground: "ff7b72" },
      { token: "type", foreground: "79c0ff" },
      { token: "number.register", foreground: "d2a8ff" },
      { token: "number.hex", foreground: "79c0ff" },
      { token: "number", foreground: "79c0ff" },
      { token: "string", foreground: "a5d6ff" },
      { token: "comment", foreground: "8b949e", fontStyle: "italic" },
      { token: "tag.label", foreground: "ffa657" },
    ],
    colors: {
      "editor.background": "#0d1117",
      "editor.foreground": "#c9d1d9",
      "editorLineNumber.foreground": "#484f58",
      "editorLineNumber.activeForeground": "#c9d1d9",
      "editor.selectionBackground": "#264f78aa",
      "editor.lineHighlightBackground": "#161b22",
      "editorCursor.foreground": "#58a6ff",
      "editorIndentGuide.background1": "#21262d",
    },
  });
}

export { SMALI_ID };
