// @ts-check

/** @type {import('@docusaurus/plugin-content-docs').SidebarsConfig} */
const sidebars = {
  docs: [
    {
      type: 'category',
      label: 'Start',
      collapsible: false,
      items: ['intro', 'start/download', 'start/quick-start'],
    },
    {
      type: 'category',
      label: 'Using Orivon',
      collapsible: false,
      items: [
        'using/permissions',
        'using/names-and-content',
        'using/web3-score',
        'using/everyday-browsing',
        'using/privacy',
        'using/known-limitations',
      ],
    },
    {
      type: 'category',
      label: 'Building for Orivon',
      collapsible: false,
      items: [
        {
          type: 'category',
          label: 'Web3sites',
          link: {type: 'doc', id: 'build/web3sites'},
          collapsed: false,
          items: ['build/orivon-functions', 'build/supported-functions', 'build/supported-wasix-functions', 'build/limitations', 'build/linux-programs', 'build/java', 'build/node-projects'],
        },
        'build/port-an-app',
        {
          type: 'category',
          label: 'Other',
          collapsed: false,
          items: ['build/frameworks'],
        },
      ],
    },
    {
      type: 'category',
      label: 'Project',
      collapsible: false,
      items: [
        'project/roadmap',
        'project/get-involved',
        'project/channels',
        'project/acknowledgements',
        'project/changelog',
      ],
    },
  ],
};

export default sidebars;
