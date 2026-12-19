/**
 * Standard Salesforce objects allowed by Assignment #1 and their curated
 * default field lists (5-10 fields each) so initial load is immediately useful.
 */
export const ALLOWED_OBJECTS = [
  {
    name: 'Account',
    label: 'Account',
    defaultFields: [
      'Name',
      'Type',
      'Industry',
      'Phone',
      'Website',
      'BillingCity',
      'AnnualRevenue',
      'Rating'
    ]
  },
  {
    name: 'Opportunity',
    label: 'Opportunity',
    defaultFields: [
      'Name',
      'StageName',
      'CloseDate',
      'Amount',
      'Probability',
      'Type',
      'LeadSource'
    ]
  },
  {
    name: 'Lead',
    label: 'Lead',
    defaultFields: [
      'FirstName',
      'LastName',
      'Company',
      'Title',
      'Email',
      'Phone',
      'Status',
      'LeadSource'
    ]
  },
  {
    name: 'Contact',
    label: 'Contact',
    defaultFields: [
      'FirstName',
      'LastName',
      'Email',
      'Phone',
      'Title',
      'Department',
      'MailingCity'
    ]
  },
  {
    name: 'Case',
    label: 'Case',
    defaultFields: [
      'CaseNumber',
      'Subject',
      'Status',
      'Priority',
      'Origin',
      'Type',
      'Reason'
    ]
  }
];

export const ALLOWED_OBJECT_NAMES = new Set(ALLOWED_OBJECTS.map((obj) => obj.name));

export const MIN_SELECTED_FIELDS = 5;
export const MAX_SELECTED_FIELDS = 10;
export const PAGE_SIZE = 20;

export function getObjectConfig(objectName) {
  return ALLOWED_OBJECTS.find((obj) => obj.name === objectName) || null;
}
