import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import './BlogDetails.scss';
import image from './image.png';
import { blogDetails, recent_blogs } from './BlogDetailsConstantData';
import ReactGA from 'react-ga4';

export default function BlogDetails() {
  const { blogId } = useParams();
  const navigate = useNavigate();
  const [blogsLength] = useState(blogDetails.length);

  useEffect(() => {
    window.scrollTo(0, 0);
    try { ReactGA.event({ category: 'Blogs', action: 'blog_view', label: String(blogId) }); } catch {}
  }, [blogId]);

  const selectedBlog = blogDetails.find((blog) => String(blog.id) === String(blogId));
  if (!selectedBlog) return <div>Blog not found</div>;

  const handleNextBlog = () => {
    try { ReactGA.event({ category: 'Blogs', action: 'blog_next', label: String(Number(blogId) + 1) }); } catch {}
    navigate(`/blogdetails/${Number(blogId) + 1}`);
    window.scrollTo(0, 0);
  };

  const handleOnClickBlog = (index) => {
    try { ReactGA.event({ category: 'Blogs', action: 'blog_recent_open', label: String(index + 1) }); } catch {}
    navigate(`/blogdetails/${index + 1}`);
    window.scrollTo(0, 0);
  };

  const handleShowMore = () => {
    try { ReactGA.event({ category: 'Blogs', action: 'show_more' }); } catch {}
    navigate('/blogs');
  };

  return (
    <div>
      <section className='blogDetails'>
        <div className='fluid-container'>
          <div className='left_container'>
            <div className='heading'>
              {selectedBlog?.head && <h2>{selectedBlog.head}</h2>}
            </div>
            <div className='date_box'>
              <span></span>
              <p>{selectedBlog?.date}</p>
              <div className='horizontal-line'></div>
            </div>
            <div className='blog_information'>
              <div className='analysis_points_cont'>
                {selectedBlog?.name?.map((subEle, subIndex) => (
                  <div className='analysis_box' key={subIndex}>
                    {subEle?.type && <h4>{subEle.type}</h4>}
                    {subEle?.subType && <h5>{subEle.subType}</h5>}
                    {subEle?.description?.map((desc, i) => (
                      <div className='analysis_subheading' key={i}>
                        <p>{desc?.para}</p>
                      </div>
                    ))}
                    {Array.isArray(subEle?.images) && subEle.images.length > 1 ? (
                      <div className='multiple_images'>
                        {subEle.images.map((imgItem, i) => (
                          <img key={i} src={imgItem?.img} alt={`Image ${i}`} />
                        ))}
                      </div>
                    ) : (
                      (subEle?.images || []).map((imgItem, i) => (
                        <img key={i} src={imgItem?.img} alt={`Image ${i}`} />
                      ))
                    )}
                    {Array.isArray(subEle?.links) && subEle.links.map((link, i) => (
                      <div className='links' key={i}>
                        <a href={link?.a} target='_blank' rel='noreferrer' className='anchor'>
                          {link?.a}
                        </a>
                      </div>
                    ))}
                    {Array.isArray(subEle?.lists) && subEle.lists.length > 0 && (
                      <ul className='list'>
                        {subEle.lists.map((li, i) => (
                          <li className='list_item' key={i}>{li}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </div>
            {Number(blogId) !== Number(blogsLength) && (
              <div className='button_Container'>
                <button onClick={handleNextBlog}>Next Blog</button>
              </div>
            )}
          </div>
          <div className='right_container'>
            <h4>RECENT BLOGS</h4>
            <div className='recent_blog_containers'>
              {recent_blogs.map((ele, index) => (
                <React.Fragment key={index}>
                  <div className='recent_blog_box' onClick={() => handleOnClickBlog(index)}>
                    <div className='left_recent_blog'>
                      <h5>{ele.head}</h5>
                      <p>{ele.description}</p>
                    </div>
                    <div className='right_recent_blog'>
                      <img src={ele.img} alt='Recent blog image' />
                    </div>
                  </div>
                  {recent_blogs.length !== index + 1 && <div className='horizontal-line'></div>}
                </React.Fragment>
              ))}
            </div>
            <button onClick={handleShowMore}>SHOW MORE</button>
          </div>
        </div>
      </section>
    </div>
  );
}
