/** the options `caml()` takes */
export interface CamlOpts {
  /** called when a CAML attribute is detected during parsing */
  addAttr?: (key: string, value: string) => void;
  /** toggle CAML parsing. Default: true */
  attrs?: { enable?: boolean };
}
