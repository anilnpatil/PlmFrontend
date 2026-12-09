import {
  electricalPartAssemblyMismatch,
  parseElectricalPartFileName,
} from './electrical-part-file-name';

describe('parseElectricalPartFileName', () => {
  it('parses part and assembly numbers from a server file path', () => {
    expect(parseElectricalPartFileName('C:\\nextone\\604-1010-01-A_basecode.pdf')).toEqual({
      fileName: '604-1010-01-A_basecode.pdf',
      partNumber: '604-1010-01-A',
      partName: 'basecode',
      mainAssemblyNumber: '604',
      subAssemblyNumber: '1010',
    });
  });

  it('continues to parse legacy part filenames without assembly numbers', () => {
    expect(parseElectricalPartFileName('EL-23_Pressure sensor.pdf')).toMatchObject({
      partNumber: 'EL-23',
      partName: 'Pressure sensor',
      mainAssemblyNumber: null,
      subAssemblyNumber: null,
    });
  });
});

describe('electricalPartAssemblyMismatch', () => {
  const filePath = 'C:\\nextone\\604-1010-01-A_basecode.pdf';

  it('checks the main assembly but ignores the subassembly for direct-main imports', () => {
    expect(electricalPartAssemblyMismatch(filePath, '604', null)).toBeNull();
    expect(electricalPartAssemblyMismatch(filePath, '605', null)).toContain(
      'selected main assembly is "605"',
    );
  });

  it('checks both assembly numbers for subassembly imports', () => {
    expect(electricalPartAssemblyMismatch(filePath, '604', '1010')).toBeNull();
    expect(electricalPartAssemblyMismatch(filePath, '604', '604-1010')).toBeNull();
    expect(electricalPartAssemblyMismatch(filePath, '604', '1020')).toContain(
      'selected subassembly is "1020"',
    );
    expect(electricalPartAssemblyMismatch(filePath, '605', '1010')).toContain(
      'selected main assembly is "605"',
    );
  });
});
