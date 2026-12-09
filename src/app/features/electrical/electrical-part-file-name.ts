export interface ParsedElectricalPartFileName {
  fileName: string;
  partNumber: string;
  partName: string;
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
    mainAssemblyNumber: assemblyNumbers?.[1] ?? null,
    subAssemblyNumber: assemblyNumbers?.[2] ?? null,
  };
}

export function electricalPartAssemblyMismatch(
  filePath: string,
  selectedMainAssemblyNumber: string,
  selectedSubAssemblyNumber: string | null,
): string | null {
  const file = parseElectricalPartFileName(filePath);
  if (!file.mainAssemblyNumber || !file.subAssemblyNumber) {
    return null;
  }
  if (file.mainAssemblyNumber.toLowerCase() !== selectedMainAssemblyNumber.toLowerCase()) {
    return `File "${file.fileName}" is for main assembly "${file.mainAssemblyNumber}", `
      + `but the selected main assembly is "${selectedMainAssemblyNumber}". Select the matching main assembly before adding it.`;
  }
  if (selectedSubAssemblyNumber === null) {
    return null;
  }

  const fileSubAssemblyNumber = file.subAssemblyNumber.toLowerCase();
  const selectedNumber = selectedSubAssemblyNumber.toLowerCase();
  const subAssemblyMatches = selectedNumber === fileSubAssemblyNumber
    || selectedNumber === `${selectedMainAssemblyNumber.toLowerCase()}-${fileSubAssemblyNumber}`
    || selectedNumber.endsWith(`-${fileSubAssemblyNumber}`);
  if (!subAssemblyMatches) {
    return `File "${file.fileName}" is for subassembly "${file.subAssemblyNumber}" `
      + `under main assembly "${file.mainAssemblyNumber}", but the selected subassembly is `
      + `"${selectedSubAssemblyNumber}". Select the matching subassembly before adding it.`;
  }
  return null;
}
