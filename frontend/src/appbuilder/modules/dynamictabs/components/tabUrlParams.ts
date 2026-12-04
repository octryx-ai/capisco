const getUrlParams = (): Record<string, string> => {
  const params: Record<string, string> = {};
  const queryString = window.location.search;
  const urlParams = new URLSearchParams(queryString);
  
  urlParams.forEach((value, key) => {
    params[key] = value;
  });
  
  return params;
};

export { getUrlParams };
