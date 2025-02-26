import { Tag } from "react-konva";

class TagHelper
{

    constructor (){}

    extractTagNamesFromObjects(videoTagList)
    {

        return videoTagList?.map((tagDetails) => tagDetails.tagName);
    }

}

export default TagHelper;