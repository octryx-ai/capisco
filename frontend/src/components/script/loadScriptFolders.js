const FOLDER_LOAD_ATTEMPTS = 3;

/** Loads all folders, retrying up to three times with a growing pause (1s, 2s) before giving up. */
export const loadFoldersWithRetry = async (scriptService) => {
  let retryCount = 0;
  let foldersData = [];
  while (retryCount < FOLDER_LOAD_ATTEMPTS) {
    try {
      foldersData = await scriptService.getAllFolders();
      break;
    } catch (folderError) {
      retryCount++;
      console.warn(`Attempt ${retryCount} to load folders failed:`, folderError);
      if (retryCount === FOLDER_LOAD_ATTEMPTS) {
        throw folderError;
      }
      await new Promise(resolve => setTimeout(resolve, 1000 * retryCount));
    }
  }
  return foldersData;
};
