class TagHelper
{

    constructor (){}

    static extractTagNamesFromObjects(videoTagList)
    {
        if (!Array.isArray(videoTagList)) return [];
        
        return videoTagList.map((tagDetails) => {
            // Handle different tag structures
            if (typeof tagDetails === 'string') {
                return tagDetails; // Direct string tag
            } else if (tagDetails?.tagName) {
                return tagDetails.tagName; // Object with tagName property
            } else if (tagDetails?.name) {
                return tagDetails.name; // Object with name property
            } else if (tagDetails?.tag) {
                return tagDetails.tag; // Object with tag property
            } else if (tagDetails?.value) {
                return tagDetails.value; // Object with value property
            } else if (tagDetails?.text) {
                return tagDetails.text; // Object with text property
            } else if (tagDetails?.label) {
                return tagDetails.label; // Object with label property
            } else {
                // Try to convert to string if it's a simple object
                return typeof tagDetails === 'object' ? JSON.stringify(tagDetails) : String(tagDetails);
            }
        }).filter(Boolean);
    }

    // Debug function to show tag structure
    static debugTagStructure(videoTagList) {
        console.log("🏷️ Tag Structure Debug:");
        console.log("Raw videoTagList:", videoTagList);
        
        if (Array.isArray(videoTagList)) {
            videoTagList.forEach((tag, index) => {
                console.log(`Tag ${index}:`, {
                    type: typeof tag,
                    value: tag,
                    tagName: tag?.tagName,
                    name: tag?.name,
                    tag: tag?.tag,
                    value: tag?.value,
                    text: tag?.text,
                    label: tag?.label
                });
            });
        }
        
        const extracted = this.extractTagNamesFromObjects(videoTagList);
        console.log("Extracted tags:", extracted);
        return extracted;
    }

}

export default TagHelper;