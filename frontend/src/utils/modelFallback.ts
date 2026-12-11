/**
 * Utility to resolve default 3D model sample files for projects and models
 * when no custom 3D file has been uploaded or when restoring fallback assets.
 */
export function getDefaultProjectModelSrc(category: string = '', name: string = ''): string {
  const n = (name + ' ' + category).toLowerCase();
  if (n.includes('chair') || n.includes('furniture')) {
    return '/models/SheenChair.glb';
  }
  if (n.includes('robot') || n.includes('toy') || n.includes('car')) {
    return '/models/RobotExpressive.glb';
  }
  if (n.includes('shoe') || n.includes('footwear') || n.includes('sneaker') || n.includes('pegasus') || n.includes('product-3')) {
    return 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/MaterialsVariantsShoe/glTF-Binary/MaterialsVariantsShoe.glb';
  }
  // Default sample model for all standard projects
  return '/models/SheenChair.glb';
}
