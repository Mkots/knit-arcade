/* THIS FILE WAS GENERATED AUTOMATICALLY BY PAYLOAD. */
/* DO NOT MODIFY IT BECAUSE IT COULD BE REWRITTEN AT ANY TIME. */

import { FixedToolbarFeatureClient as FixedToolbarFeatureClient_e70f5e05f09f93e00b997edb1ef0c864 } from "@payloadcms/richtext-lexical/client";
import { BlocksFeatureClient as BlocksFeatureClient_e70f5e05f09f93e00b997edb1ef0c864 } from "@payloadcms/richtext-lexical/client";
import { LinkFeatureClient as LinkFeatureClient_e70f5e05f09f93e00b997edb1ef0c864 } from "@payloadcms/richtext-lexical/client";
import { OrderedListFeatureClient as OrderedListFeatureClient_e70f5e05f09f93e00b997edb1ef0c864 } from "@payloadcms/richtext-lexical/client";
import { UnorderedListFeatureClient as UnorderedListFeatureClient_e70f5e05f09f93e00b997edb1ef0c864 } from "@payloadcms/richtext-lexical/client";
import { BoldFeatureClient as BoldFeatureClient_e70f5e05f09f93e00b997edb1ef0c864 } from "@payloadcms/richtext-lexical/client";
import { ItalicFeatureClient as ItalicFeatureClient_e70f5e05f09f93e00b997edb1ef0c864 } from "@payloadcms/richtext-lexical/client";
import { HeadingFeatureClient as HeadingFeatureClient_e70f5e05f09f93e00b997edb1ef0c864 } from "@payloadcms/richtext-lexical/client";
import { ParagraphFeatureClient as ParagraphFeatureClient_e70f5e05f09f93e00b997edb1ef0c864 } from "@payloadcms/richtext-lexical/client";
import { RscEntryLexicalCell as RscEntryLexicalCell_44fe37237e0ebf4470c9990d8cb7b07e } from "@payloadcms/richtext-lexical/rsc";
import { RscEntryLexicalField as RscEntryLexicalField_44fe37237e0ebf4470c9990d8cb7b07e } from "@payloadcms/richtext-lexical/rsc";
import { LexicalDiffComponent as LexicalDiffComponent_44fe37237e0ebf4470c9990d8cb7b07e } from "@payloadcms/richtext-lexical/rsc";
import { QueryPresetsWhereField as QueryPresetsWhereField_3817bf644402e67bfe6577f60ef982de } from "@payloadcms/ui";
import { CollectionQuerySortField as CollectionQuerySortField_3817bf644402e67bfe6577f60ef982de } from "@payloadcms/ui";
import { CollectionFilter as CollectionFilter_3817bf644402e67bfe6577f60ef982de } from "@payloadcms/ui";
import { UploadDropzoneCollectionsField as UploadDropzoneCollectionsField_3817bf644402e67bfe6577f60ef982de } from "@payloadcms/ui";
import { WelcomeWidget as WelcomeWidget_ab83ff7e88da8d3530831f296ec4756a } from "@payloadcms/ui/rsc";
import { CollectionCards as CollectionCards_ab83ff7e88da8d3530831f296ec4756a } from "@payloadcms/ui/rsc";
import { CollectionQueryWidget as CollectionQueryWidget_ab83ff7e88da8d3530831f296ec4756a } from "@payloadcms/ui/rsc";
import { ActivityWidget as ActivityWidget_ab83ff7e88da8d3530831f296ec4756a } from "@payloadcms/ui/rsc";
import { UploadDropzoneWidget as UploadDropzoneWidget_ab83ff7e88da8d3530831f296ec4756a } from "@payloadcms/ui/rsc";

import { AdministratorActions as AdministratorActions_2819ba5279cd3b226da10d3e889dfb7c } from "../../administrators/administrator-actions.tsx";
import { InviteForm as InviteForm_19a4ec489fd7114a2ad33894df0ac641 } from "../../administrators/invite-form.tsx";
import { VersionField as VersionField_a10bd8048078da888bcdb28cb2f73727 } from "../../documents/conflict.tsx";
import { TakeOverButton as TakeOverButton_0889265ef280c8100b61af68b8800e07 } from "../../documents/take-over-button.tsx";
import { FieldReasons as FieldReasons_567f65d234dfb99cdf74b738b6b89fe6 } from "../../publications/field-reasons.tsx";
import { PublicationState as PublicationState_5af2114e463a110213543b9c79c39768 } from "../../publications/state.tsx";
import { Navigation as Navigation_627057618d3b6108a9fb9f2f7a20e88b } from "../../views/navigation.tsx";
import { PlayersPage as PlayersPage_c0aebea7dfec838231c694d1b00a53c6 } from "../../views/pages.tsx";
import { TournamentsPage as TournamentsPage_c0aebea7dfec838231c694d1b00a53c6 } from "../../views/pages.tsx";
import { SwitchesPage as SwitchesPage_c0aebea7dfec838231c694d1b00a53c6 } from "../../views/pages.tsx";
import { AuditPage as AuditPage_c0aebea7dfec838231c694d1b00a53c6 } from "../../views/pages.tsx";
import { AccessTokensPage as AccessTokensPage_c0aebea7dfec838231c694d1b00a53c6 } from "../../views/pages.tsx";

/** @type import('payload').ImportMap */
export const importMap = {
  "/publications/field-reasons.tsx#FieldReasons": FieldReasons_567f65d234dfb99cdf74b738b6b89fe6,
  "/documents/conflict.tsx#VersionField": VersionField_a10bd8048078da888bcdb28cb2f73727,
  "/publications/state.tsx#PublicationState": PublicationState_5af2114e463a110213543b9c79c39768,
  "/documents/take-over-button.tsx#TakeOverButton": TakeOverButton_0889265ef280c8100b61af68b8800e07,
  "@payloadcms/richtext-lexical/rsc#RscEntryLexicalCell":
    RscEntryLexicalCell_44fe37237e0ebf4470c9990d8cb7b07e,
  "@payloadcms/richtext-lexical/rsc#RscEntryLexicalField":
    RscEntryLexicalField_44fe37237e0ebf4470c9990d8cb7b07e,
  "@payloadcms/richtext-lexical/rsc#LexicalDiffComponent":
    LexicalDiffComponent_44fe37237e0ebf4470c9990d8cb7b07e,
  "@payloadcms/richtext-lexical/client#FixedToolbarFeatureClient":
    FixedToolbarFeatureClient_e70f5e05f09f93e00b997edb1ef0c864,
  "@payloadcms/richtext-lexical/client#BlocksFeatureClient":
    BlocksFeatureClient_e70f5e05f09f93e00b997edb1ef0c864,
  "@payloadcms/richtext-lexical/client#LinkFeatureClient":
    LinkFeatureClient_e70f5e05f09f93e00b997edb1ef0c864,
  "@payloadcms/richtext-lexical/client#OrderedListFeatureClient":
    OrderedListFeatureClient_e70f5e05f09f93e00b997edb1ef0c864,
  "@payloadcms/richtext-lexical/client#UnorderedListFeatureClient":
    UnorderedListFeatureClient_e70f5e05f09f93e00b997edb1ef0c864,
  "@payloadcms/richtext-lexical/client#BoldFeatureClient":
    BoldFeatureClient_e70f5e05f09f93e00b997edb1ef0c864,
  "@payloadcms/richtext-lexical/client#ItalicFeatureClient":
    ItalicFeatureClient_e70f5e05f09f93e00b997edb1ef0c864,
  "@payloadcms/richtext-lexical/client#HeadingFeatureClient":
    HeadingFeatureClient_e70f5e05f09f93e00b997edb1ef0c864,
  "@payloadcms/richtext-lexical/client#ParagraphFeatureClient":
    ParagraphFeatureClient_e70f5e05f09f93e00b997edb1ef0c864,
  "/administrators/administrator-actions.tsx#AdministratorActions":
    AdministratorActions_2819ba5279cd3b226da10d3e889dfb7c,
  "/administrators/invite-form.tsx#InviteForm": InviteForm_19a4ec489fd7114a2ad33894df0ac641,
  "/views/navigation.tsx#Navigation": Navigation_627057618d3b6108a9fb9f2f7a20e88b,
  "/views/pages.tsx#PlayersPage": PlayersPage_c0aebea7dfec838231c694d1b00a53c6,
  "/views/pages.tsx#TournamentsPage": TournamentsPage_c0aebea7dfec838231c694d1b00a53c6,
  "/views/pages.tsx#SwitchesPage": SwitchesPage_c0aebea7dfec838231c694d1b00a53c6,
  "/views/pages.tsx#AuditPage": AuditPage_c0aebea7dfec838231c694d1b00a53c6,
  "/views/pages.tsx#AccessTokensPage": AccessTokensPage_c0aebea7dfec838231c694d1b00a53c6,
  "@payloadcms/ui/rsc#WelcomeWidget": WelcomeWidget_ab83ff7e88da8d3530831f296ec4756a,
  "@payloadcms/ui/rsc#CollectionCards": CollectionCards_ab83ff7e88da8d3530831f296ec4756a,
  "@payloadcms/ui/rsc#CollectionQueryWidget":
    CollectionQueryWidget_ab83ff7e88da8d3530831f296ec4756a,
  "@payloadcms/ui#QueryPresetsWhereField": QueryPresetsWhereField_3817bf644402e67bfe6577f60ef982de,
  "@payloadcms/ui#CollectionQuerySortField":
    CollectionQuerySortField_3817bf644402e67bfe6577f60ef982de,
  "@payloadcms/ui/rsc#ActivityWidget": ActivityWidget_ab83ff7e88da8d3530831f296ec4756a,
  "@payloadcms/ui#CollectionFilter": CollectionFilter_3817bf644402e67bfe6577f60ef982de,
  "@payloadcms/ui/rsc#UploadDropzoneWidget": UploadDropzoneWidget_ab83ff7e88da8d3530831f296ec4756a,
  "@payloadcms/ui#UploadDropzoneCollectionsField":
    UploadDropzoneCollectionsField_3817bf644402e67bfe6577f60ef982de,
};
