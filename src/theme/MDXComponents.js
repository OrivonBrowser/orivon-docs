import MDXComponents from '@theme-original/MDXComponents';
import Shot from '@site/src/components/Shot';
import {Cards, Card} from '@site/src/components/Cards';
import {DownloadTable} from '@site/src/components/Download';
import {StackPicker, Variant, Framework, AppFile} from '@site/src/components/Stack';
import NodeSupport, {WasixSupport} from '@site/src/components/NodeSupport';
import LinuxSupport, {LinuxLegend, LinuxLimits, LinuxOverview, LinuxReasons} from '@site/src/components/LinuxSupport';
import LinuxCheck from '@site/src/components/LinuxSupport/Check';

// Available in every page without an import.
export default {
  ...MDXComponents,
  Shot,
  Cards,
  Card,
  DownloadTable,
  StackPicker,
  Variant,
  Framework,
  AppFile,
  NodeSupport,
  WasixSupport,
  LinuxSupport,
  LinuxLegend,
  LinuxLimits,
  LinuxOverview,
  LinuxReasons,
  LinuxCheck,
};
