class TagHelper
{

    constructor (){}

    static extractTagNamesFromObjects(videoTagList)
    {
        if (!Array.isArray(videoTagList)) return [];
        return videoTagList.map((tagDetails) => tagDetails?.tagName).filter(Boolean);
    }

}

export default TagHelper;