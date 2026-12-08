type UndefinedToOptional<T extends BaseCSVImport> = T extends BaseCSVImport
  ? {
      [K in keyof T as undefined extends T[K] ? never : K]: T[K];
    } & {
      [K in keyof T as undefined extends T[K] ? K : never]?: T[K];
    }
  : never;
type ReZip<T extends BaseCSVImport> = T extends BaseCSVImport
  ? {
      [K in keyof T]: T[K];
    }
  : never;
type SpreadType<T> = T extends (infer A)[] ? A : T;

export type StrType =
  | "string"
  | "number"
  | "object"
  | "boolean"
  | "undefined"
  | "null";

interface TypeMapHelper {
  [key: string]: Set<StrType>;
}
interface BaseCSVImport {
  [key: string]: string | number | boolean | object | null | undefined;
}

type StrTypePrimToType<T> = T extends "string"
  ? string
  : T extends "number"
    ? number
    : T extends "boolean"
      ? boolean
      : T extends "object"
        ? object
        : T extends "undefined"
          ? undefined
          : T extends "null"
            ? null
            : never;
type PrimToStrType<T> = T extends null
  ? "null"
  : T extends string
    ? "string"
    : T extends number
      ? "number"
      : T extends boolean
        ? "boolean"
        : T extends object
          ? "object"
          : T extends undefined
            ? "undefined"
            : never;

type StrTypeToType<T> = T extends Set<infer A> ? StrTypePrimToType<A> : never;

export type CSVImport<T extends TypeMapHelper> = T extends TypeMapHelper
  ? ReZip<
      UndefinedToOptional<{
        -readonly [K in keyof T]: StrTypeToType<T[K]>;
      }>
    >[]
  : never;

export type TypeMapHelperSets<T extends BaseCSVImport> = T extends BaseCSVImport
  ? {
      [K in keyof T]-?: Set<PrimToStrType<T[K]>>;
    }
  : never;

type CreateTypeMapHelper<T extends BaseCSVImport> = T extends BaseCSVImport
  ? {
      [K in keyof T]-?: PrimToStrType<T[K]>[];
    }
  : never;

export type GetOut<T extends TypeMap<any, any, any, any, any>> =
  T extends TypeMap<any, any, any, any, infer A> ? A : never;
export class TypeMap<
  T extends BaseCSVImport,
  A extends unknown[] = [],
  B extends unknown[] = [],
  H extends TypeMapHelper = TypeMapHelperSets<T>,
  O extends unknown = CSVImport<H>,
> {
  innerMap: H;
  exp?: (val: O, ...args: B) => CSVImport<H>;
  imp?: (val: CSVImport<H>, ...args: A) => O;
  /** The unit of each column. The header gives it after a dot, as in MusicBox: "molecularWeight.kg mol-1". */
  units: Partial<Record<keyof H, string>> = {};
  constructor(typeMap: CreateTypeMapHelper<T>) {
    this.innerMap = Object.fromEntries(
      Object.entries(typeMap).map(([k, v]) => [
        k,
        new Set<SpreadType<typeof v>>(Array.isArray(v) ? v : [v]),
      ]),
    ) as H;
  }
  setConv<NO extends unknown, NA extends unknown[], NB extends unknown[]>(
    imp: (val: CSVImport<H>, ...args: NA) => NO,
    exp: (val: NO, ...args: NB) => CSVImport<H>,
  ) {
    //@ts-expect-error
    this.imp = imp;
    //@ts-expect-error
    this.exp = exp;
    return this as unknown as TypeMap<T, NA, NB, H, NO>;
  }
  setUnits(units: Partial<Record<keyof H, string>>) {
    this.units = units;
    return this;
  }
}

export function processCSVType<T extends Set<StrType>>(v: string, type: T) {
  let val: StrTypePrimToType<StrType> = v;
  if (!v && type.has("undefined")) {
    val = undefined;
  } else if (!type.has("string")) {
    try {
      val = JSON.parse(v);
    } catch (e) {
      throw new Error(
        `${JSON.stringify(val)} is not of type ${JSON.stringify([...type.values()])}`,
      );
    }
  }
  if (!type.has(typeof val as StrType)) {
    throw new Error(
      `${JSON.stringify(val)} is not of type ${JSON.stringify([...type.values()])}`,
    );
  }
  return val as StrTypeToType<T>;
}

/**
 * Splits the text of a CSV file into rows of cells. A cell in double quotes
 * can contain commas, line breaks, and doubled quotes ("") for one quote.
 */
export function parseCSVText(csvText: string): string[][] {
  const text = csvText.replace(/(\r?\n)+$/, "");
  const rows: string[][] = [[]];
  let cell = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        cell += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      rows[rows.length - 1].push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      rows[rows.length - 1].push(cell);
      cell = "";
      rows.push([]);
    } else {
      cell += char;
    }
  }
  rows[rows.length - 1].push(cell);
  return rows;
}

/** Writes rows of cells as the text of a CSV file. Each cell is in quotes. */
export function toCSVText(data: string[][]): string {
  return data
    .map((row) => `"${row.map((v) => v.replace(/"/g, '""')).join('","')}"`)
    .join("\n");
}

export function importCSVArray() {
  return new Promise<string[][]>((resolve, reject) => {
    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = ".csv";
    fileInput.addEventListener("change", (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      file
        ?.text()
        .then((csvText) => {
          resolve(parseCSVText(csvText));
        })
        .catch(reject);
    });
    fileInput.click();
  });
}
export function exportCSVArray(
  data: string[][],
  filename: string = "download",
) {
  const blob = new Blob([toCSVText(data)], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${filename}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
export async function importCSV<
  const T extends TypeMap<any, A, any, any, any>,
  A extends unknown[],
>(type: T, ...args: A) {
  return parseCSVRows(type, await importCSVArray(), ...args);
}

/**
 * Checks the header and the types of the rows of a CSV file against a type
 * map, and converts the rows with the import function of the map.
 * @throws Error when a header is unknown or missing, or a cell has a wrong type.
 */
export function parseCSVRows<
  const T extends TypeMap<any, A, any, any, any>,
  A extends unknown[],
>(type: T, raw: string[][], ...args: A) {
  const typeMap = type.innerMap;
  // The unit after the dot of a header is only for the reader.
  const [header, ...data] = [
    raw[0].map((h) => h.trim().split(".")[0]),
    ...raw.slice(1),
  ];
  const headerChecker = new Set(Object.keys(typeMap));
  header.forEach((value) => {
    if (!headerChecker.has(value)) {
      throw new Error(
        `"${value}" is duplicated or is not in the remaining ${JSON.stringify([...headerChecker.values()])} headers`,
      );
    }
    headerChecker.delete(value);
  });
  if (
    !(
      headerChecker.size === 0 ||
      [...headerChecker.values()].every((v) => typeMap[v].has("undefined"))
    )
  ) {
    throw new Error("not enough headers");
  }
  const out = data.map((data) => {
    if (data.length !== header.length) {
      throw new Error("column length does not match headers");
    }
    return Object.fromEntries(
      data.flatMap((v, i) => {
        const val = processCSVType(v, typeMap[header[i]]);
        return val === undefined ? [] : [[header[i], val]];
      }),
    );
  }) as CSVImport<T["innerMap"]>;
  return (type.imp?.(out, ...args) ?? out) as GetOut<T>;
}
export function exportCSV<
  T extends TypeMap<any, any, A, any, any>,
  A extends unknown[],
>(type: T, exportData: GetOut<T>, filename: string = "download", ...args: A) {
  const typeMap = type.innerMap;
  const data = (type.exp?.(exportData, ...args) ?? exportData) as CSVImport<
    T["innerMap"]
  >;
  const keys = Object.keys(typeMap);
  const headerRows = Object.fromEntries(keys.map((v, i) => [v, i]));
  const headers = keys.map((k) =>
    type.units[k] ? `${k}.${type.units[k]}` : k,
  );
  exportCSVArray(
    [
      headers,
      ...data.map((val) =>
        Object.entries(val).reduce(
          (row, [k, v]) => (
            typeMap[k] &&
              (row[headerRows[k]] =
                typeMap[k].has("string") && typeof v === "string"
                  ? v
                  : (JSON.stringify(v) ?? "")),
            row
          ),
          Array(keys.length).fill(""),
        ),
      ),
    ],
    filename,
  );
}
