import { calculateProjectProgress, StageProgress } from './overview-dashboard.page';

describe('calculateProjectProgress', () => {
  const project = {
    id: 1,
    projectNumber: 'P-001',
    projectName: 'Sample project',
    projectDescription: null,
    customerName: 'Sample customer',
    customerAddress: null,
    targetStartDate: null,
    targetEndDate: null,
    createdAt: '2025-01-01T00:00:00Z',
  };

  it('counts completed and pending items only from accessible stages', () => {
    const stages: StageProgress[] = [
      { id: 'parts', label: 'Parts', state: 'available', total: 4, completed: 3, pending: 1 },
      { id: 'stock', label: 'Stock', state: 'available', total: 2, completed: 1, pending: 1 },
      {
        id: 'assembly',
        label: 'Assembly',
        state: 'restricted',
        total: 0,
        completed: 0,
        pending: 0,
        message: 'No access',
      },
    ];

    expect(calculateProjectProgress(project, stages)).toMatchObject({
      total: 6,
      completed: 4,
      pending: 2,
      percent: 67,
      hasUnavailableStages: true,
    });
  });

  it('leaves the percentage unset when there are no countable items', () => {
    expect(calculateProjectProgress(project, [
      { id: 'parts', label: 'Parts', state: 'empty', total: 0, completed: 0, pending: 0 },
    ])).toMatchObject({
      total: 0,
      completed: 0,
      pending: 0,
      percent: null,
      hasUnavailableStages: false,
    });
  });
});
