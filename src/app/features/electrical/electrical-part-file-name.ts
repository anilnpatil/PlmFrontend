export interface ParsedElectricalPartFileName {
  fileName: string;
  partNumber: string;
  partName: string;
  projectNumber: string | null;
  mainAssemblyNumber: string | null;
  subAssemblyNumber: string | null;
}

export function parseElectricalPartFileName(filePath: string): ParsedElectricalPartFileName {
  const fileName = filePath.trim().split(/[\\/]/).pop() ?? '';
  const extensionIndex = fileName.lastIndexOf('.');
  const baseName = extensionIndex > 0 ? fileName.slice(0, extensionIndex) : fileName;
  const separatorIndex = baseName.indexOf('_');
  let partNumber: string;
  let partName: string;

  if (separatorIndex > 0) {
    partNumber = baseName.slice(0, separatorIndex).trim();
    partName = baseName.slice(separatorIndex + 1).trim();
  } else {
    const legacyName = /^(\S+)(?:\s+(.+))?$/.exec(baseName.trim());
    partNumber = legacyName?.[1] ?? '';
    partName = legacyName?.[2]?.trim() ?? '';
  }

  const assemblyNumbers = /^([^-]+)-([^-]+)-.+$/.exec(partNumber);
  return {
    fileName,
    partNumber,
    partName,
    projectNumber: assemblyNumbers?.[1] ?? null,
    mainAssemblyNumber: assemblyNumbers?.[2] ?? null,
    subAssemblyNumber: assemblyNumbers?.[2] ?? null,
  };
}

export function electricalPartAssemblyMismatch(
  filePath: string,
  selectedMainAssemblyNumber: string,
  selectedSubAssemblyNumber: string | null,
): string | null {
  return null;
}
