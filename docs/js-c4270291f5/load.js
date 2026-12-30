// The JSON comes from our own extraction tool (tools/extract), so its shape is trusted here.
export const loadJson = async (url) => {
    const response = await fetch(url);
    if (!response.ok)
        throw new Error(`Could not load ${String(url)}: ${response.status}`);
    return (await response.json());
};
