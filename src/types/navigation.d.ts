// One step of a breadcrumb trail (same shape as know-desk's BreadcrumbItem, renamed so it does not
// clash with the BreadcrumbItem component of the UI kit). The last step is the current page: no href.
interface BreadcrumbEntry {
   title: string;
   href?: string;
}
