import React from 'react';
import {AdultAuthGate} from '../components/AdultAuthGate';
import {AdultManagementPanel} from '../components/AdultManagementPanel';

export const AdultSection: React.FC = () => {
  return (
    <AdultAuthGate
      title="Protected Controls"
      subtitle="Enter your Adult Password to manage media links, friend approvals, and household settings."
    >
      <AdultManagementPanel isCompanion={false} />
    </AdultAuthGate>
  );
};
