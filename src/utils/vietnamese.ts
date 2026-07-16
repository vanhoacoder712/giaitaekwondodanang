export function stripVietnameseSigns(str: string): string {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

export function normalizeCompetitionWhitespace(str: string | null | undefined): string {
  if (str === null || str === undefined) return "";
  return String(str)
    .normalize("NFKC")
    .replace(/[\u00A0\u200B\u200C\u200D\uFEFF]/g, " ")
    .replace(/[–—−]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

export function smartTitleCaseVN(str: string): string {
  const separators = /^(\s+|\/|\\|\(|\)|\[|\]|,|;|:|\|)$/;
  return String(str || "")
    .toLocaleLowerCase("vi-VN")
    .split(/(\s+|\/|\\|\(|\)|\[|\]|,|;|:|\|)/g)
    .map((word) => {
      if (!word || separators.test(word)) return word;
      if (/^u\d{1,2}$/i.test(word)) return word.toUpperCase();
      if (/^[+-]?\d+([.,]\d+)?(kg|cm)?$/i.test(word) || /^\d+(-\d+)?(kg|cm)$/i.test(word)) {
        return word.toLowerCase().replace(/kg$/i, "kg").replace(/cm$/i, "cm");
      }
      return word.charAt(0).toLocaleUpperCase("vi-VN") + word.slice(1);
    })
    .join("");
}

export function normalizeCompetitionField(val: string | null | undefined, type: "cat" | "age" = "cat"): string {
  let str = normalizeCompetitionWhitespace(val);
  if (!str) return type === "cat" ? "Chung" : "";
  str = str.toLocaleLowerCase("vi-VN");
  str = str
    .replace(/\bu\s*[-.]?\s*(\d{1,2})\b/g, "U$1")
    .replace(/\bnu\b/g, "nữ")
    .replace(/\bnam\b/g, "nam")
    .replace(/\bdong\s*doi\b/g, "đồng đội")
    .replace(/đồng\s*đội/g, "đồng đội")
    .replace(/đồng\s*đôi/g, "đồng đội")
    .replace(/\bca\s*nhan\b/g, "cá nhân")
    .replace(/cá\s*nhân/g, "cá nhân")
    .replace(/\bhon\s*hop\b/g, "hỗn hợp")
    .replace(/hỗn\s*hợp/g, "hỗn hợp")
    .replace(/\bquyen\b/g, "quyền")
    .replace(/\bpoomsae\b/g, "quyền")
    .replace(/\bdoi\s*khang\b/g, "đối kháng")
    .replace(/đối\s*kháng/g, "đối kháng")
    .replace(/([+\-<>])\s*(\d+(?:[.,]\d+)?)\s*(kg|cm)\b/g, "$1$2$3")
    .replace(/(\d+(?:[.,]\d+)?)\s*-\s*(\d+(?:[.,]\d+)?)\s*(kg|cm)\b/g, "$1-$2$3")
    .replace(/\s*\/\s*/g, "/")
    .replace(/\s*\+\s*/g, "+")
    .replace(/\s+/g, " ")
    .trim();

  str = smartTitleCaseVN(str);

  const corrections: [RegExp, string][] = [
    [/Đồng\s+Đội/g, "Đồng đội"],
    [/Cá\s+Nhân/g, "Cá nhân"],
    [/Hỗn\s+Hợp/g, "Hỗn hợp"],
    [/Đối\s+Kháng/g, "Đối kháng"],
    [/\bNam\b/g, "Nam"],
    [/\bNữ\b/g, "Nữ"],
  ];

  corrections.forEach(([regex, repl]) => {
    str = str.replace(regex, repl);
  });

  str = str
    .replace(/\bU\s*(\d{1,2})\b/g, "U$1")
    .replace(/\s*\/\s*/g, "/")
    .replace(/\s+/g, " ")
    .trim();

  return (str || (type === "cat" ? "Chung" : "")).normalize("NFC");
}

export function getCompetitionKey(str: string): string {
  const norm = stripVietnameseSigns(
    normalizeCompetitionWhitespace(str)
      .toLocaleLowerCase("vi-VN")
      .replace(/\bu\s*[-.]?\s*(\d{1,2})\b/g, "u$1")
      .replace(/\bnu\b/g, "nu")
      .replace(/\bdong\s*doi\b/g, "dongdoi")
      .replace(/đồng\s*đội/g, "dongdoi")
      .replace(/đồng\s*đôi/g, "dongdoi")
      .replace(/\bca\s*nhan\b/g, "canhan")
      .replace(/cá\s*nhân/g, "canhan")
      .replace(/\bhon\s*hop\b/g, "honhop")
      .replace(/hỗn\s*hợp/g, "honhop")
      .replace(/\bquyen\b/g, "quyen")
      .replace(/\bpoomsae\b/g, "quyen")
      .replace(/\bdoi\s*khang\b/g, "doikhang")
      .replace(/đối\s*kháng/g, "doikhang")
  ).replace(/[^a-z0-9]+/g, "");
  return norm;
}

export function getCompetitionLabel(cat: string, age: string = ""): string {
  const c = normalizeCompetitionField(cat, "cat");
  const a = normalizeCompetitionField(age, "age");
  return a ? `${c} - ${a}` : c;
}

export function splitCompetitionLabel(label: string): { cat: string; age: string } {
  const norm = normalizeCompetitionWhitespace(label);
  if (!norm.includes(" - ")) {
    return {
      cat: normalizeCompetitionField(norm, "cat"),
      age: "",
    };
  }
  const parts = norm.split(" - ");
  return {
    cat: normalizeCompetitionField(parts.slice(0, -1).join(" - "), "cat"),
    age: normalizeCompetitionField(parts[parts.length - 1], "age"),
  };
}

export function isTeamCompetitionLabel(label: string): boolean {
  return getCompetitionKey(label).includes("dongdoi");
}

export interface CompetitionSortMeta {
  isTeam: number;
  u: number;
  genderRank: number;
  kg: number;
  raw: string;
}

export function getCompetitionSortMeta(label: string): CompetitionSortMeta {
  const text = normalizeCompetitionWhitespace(label).normalize("NFC");
  const key = getCompetitionKey(text);
  const uMatch = key.match(/u(\d{1,2})/);
  const kgMatch = key.match(/(\d{2,3})kg/);

  let genderRank = 9;
  if (key.includes("nam")) {
    genderRank = 1;
  } else if (key.includes("nu")) {
    genderRank = 2;
  } else if (key.includes("honhop") || key.includes("mixed")) {
    genderRank = 3;
  }

  return {
    isTeam: isTeamCompetitionLabel(text) ? 1 : 0,
    u: uMatch ? parseInt(uMatch[1], 10) : 999,
    genderRank,
    kg: kgMatch ? parseInt(kgMatch[1], 10) : 999,
    raw: text,
  };
}

export function compareCompetitionLabels(a: string, b: string): number {
  const sA = getCompetitionSortMeta(a);
  const sB = getCompetitionSortMeta(b);

  if (sA.isTeam !== sB.isTeam) {
    return sA.isTeam - sB.isTeam; // cá nhân đứng trước, đồng đội đứng sau
  }
  if (sA.u !== sB.u) {
    return sA.u - sB.u;
  }
  if (sA.genderRank !== sB.genderRank) {
    return sA.genderRank - sB.genderRank;
  }
  if (sA.kg !== sB.kg) {
    return sA.kg - sB.kg;
  }
  return sA.raw.localeCompare(sB.raw, "vi", { numeric: true, sensitivity: "base" });
}
