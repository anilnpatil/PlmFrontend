export interface ParsedDesignPartFileName {
  partNumber: string;
  partName: string;
  projectNumber: string | null;
  mainAssemblyNumber: string | null;
  subAssemblyNumber: string | null;
}

export function parseDesignPartFileName(fileName: string): ParsedDesignPartFileName | null {
  const extensionIndex = fileName.lastIndexOf('.');
  const baseName = extensionIndex > 0 ? fileName.slice(0, extensionIndex) : fileName;
  const separatorIndex = baseName.indexOf('_');

  if (separatorIndex > 0) {
    const partNumber = baseName.slice(0, separatorIndex).trim();
    const partName = baseName.slice(separatorIndex + 1).trim();
    const assemblyNumbers = /^([^-]+)-([^-]+)-.+$/.exec(partNumber);
    if (!assemblyNumbers || !partName) {
      return null;
    }
    return {
      partNumber,
      partName,
      projectNumber: assemblyNumbers[1],
      mainAssemblyNumber: assemblyNumbers[2],
      subAssemblyNumber: assemblyNumbers[2],
    };
  }

  const legacyName = /^(\S+)(?:\s+(.+))?$/.exec(baseName.trim());
  if (!legacyName) {
    return null;
  }
  return {
    partNumber: legacyName[1],
    partName: legacyName[2]?.trim() ?? '',
    projectNumber: null,
    mainAssemblyNumber: null,
    subAssemblyNumber: null,
  };
}
