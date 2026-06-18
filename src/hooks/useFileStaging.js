import { useEffect, useState } from 'react';
import { subscribeFileStaging } from '../services/fileStagingService';

export function useFileStaging() {
  const [stagingItems, setStagingItems] = useState([]);

  useEffect(() => subscribeFileStaging(setStagingItems), []);

  return stagingItems;
}
